import {IsEmail, IsEnum, Matches} from 'class-validator';
import {VenueRole} from '@prisma/client';

export class InviteStaffDto {
    @IsEmail()
    email!: string;

    @IsEnum(VenueRole)
    role!: VenueRole;

}

export class AcceptInviteDto {
    @Matches(/^\d{4,6}$/)
    pin!: string;
}
