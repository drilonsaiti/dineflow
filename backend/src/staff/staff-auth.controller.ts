import {
    BadRequestException,
    Body,
    Controller,
    HttpException,
    HttpStatus,
    Post, Req,
} from '@nestjs/common';
import {createHmac} from 'node:crypto';
import type {Request} from 'express';
import { Throttle } from '@nestjs/throttler';
import { createClient } from '@supabase/supabase-js';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { Public } from '../auth/public.decorator';
import { IsEmail, IsString, Matches } from 'class-validator';
import {staffPinPassword} from './staff-pin';

class StaffLoginDto {
    @IsEmail()
    email!: string;

    @IsString()
    @Matches(/^\d{4,6}$/, {message: 'PIN must be 4-6 digits'})
    pin!: string;
}

class EnrollPinDto extends StaffLoginDto {
    @Matches(/^\d{6,10}$/) code!: string;
}

const LOCKOUT_WINDOW_MINUTES = 15;
const MAX_ATTEMPTS = 5;

@Controller('auth/staff-login')
export class StaffAuthController {
    constructor(
        private readonly prisma: PrismaService,
        private readonly config: ConfigService,
    ) {}

    @Public()
    @Throttle({ default: { limit: 10, ttl: 60_000 } })
    @Post()
    async login(@Body() dto: StaffLoginDto, @Req() request: Request) {
        const email = dto.email.trim().toLowerCase();
        const secret = this.config.getOrThrow<string>('STAFF_PIN_SECRET');
        const sourceKey = createHmac('sha256', secret).update(request.ip ?? 'unknown').digest('hex');
        const since = new Date(Date.now() - LOCKOUT_WINDOW_MINUTES * 60000);
        const attempt = await this.prisma.$transaction(async tx => {
            await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${email}, 0))`;
            const window = {email, createdAt: {gte: since}, success: false};
            const account = await tx.staffLoginAttempt.count({where: window});
            const source = await tx.staffLoginAttempt.count({where: {...window, sourceKey}});
            if (account >= 50 || source >= MAX_ATTEMPTS) throw new HttpException('Use email recovery or try again later.', HttpStatus.TOO_MANY_REQUESTS);
            return tx.staffLoginAttempt.create({data: {email, sourceKey, success: false}});
        });
        const supabase = this.authClient();
        let {data, error} = await supabase.auth.signInWithPassword({email, password: staffPinPassword(email, dto.pin, secret)});
        const previous = this.config.get<string>('STAFF_PIN_PREVIOUS_SECRET');
        if (error && previous && previous !== secret) {
            const old = await supabase.auth.signInWithPassword({email, password: staffPinPassword(email, dto.pin, previous)});
            if (!old.error && old.data.session) {
                const upgrade = await supabase.auth.updateUser({password: staffPinPassword(email, dto.pin, secret)});
                if (!upgrade.error) ({data, error} = old);
            }
        }
        if (error || !data.session) throw new BadRequestException('Email or PIN not recognized.');
        await this.prisma.staffLoginAttempt.update({where: {id: attempt.id}, data: {success: true}});
        return {access_token: data.session.access_token, refresh_token: data.session.refresh_token};
    }

    private authClient() {
        return createClient(this.config.getOrThrow('SUPABASE_URL'), this.config.getOrThrow('SUPABASE_ANON_KEY'),
            {auth: {persistSession: false, autoRefreshToken: false}});
    }

    @Public()
    @Post('enroll')
    @Throttle({default: {limit: 5, ttl: 60000}})
    async enroll(@Body() dto: EnrollPinDto) {
        const email = dto.email.trim().toLowerCase();
        const auth = this.authClient().auth;
        const verified = await auth.verifyOtp({email, token: dto.code, type: 'email'});
        const user = verified.data.user;
        if (verified.error || !user || user.email?.toLowerCase() !== email ||
            !await this.prisma.venueMembership.count({where: {userId: user.id}})) throw new BadRequestException('Could not verify staff identity.');
        const result = await auth.updateUser({password: staffPinPassword(email, dto.pin, this.config.getOrThrow('STAFF_PIN_SECRET'))});
        if (result.error) throw new BadRequestException('Could not set PIN.');
        await this.prisma.staffLoginAttempt.deleteMany({where: {email}});
        return {updated: true};
    }
}
