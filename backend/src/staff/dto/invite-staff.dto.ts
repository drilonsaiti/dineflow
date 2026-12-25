import {IsEmail, IsEnum, Matches} from 'class-validator';
import {VenueRole} from '@prisma/client';
import {NEW_PIN_PATTERN} from '../staff-pin';

export class InviteStaffDto {
    @IsEmail()
    email!: string;

    @IsEnum(VenueRole)
    role!: VenueRole;

}

export class AcceptInviteDto {
    @Matches(NEW_PIN_PATTERN, {message: 'PIN must be 6 digits'})
    pin!: string;
}
