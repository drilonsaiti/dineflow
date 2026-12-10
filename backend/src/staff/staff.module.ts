import {Module} from '@nestjs/common';
import {StaffInvitationController} from './staff-invitation.controller';
import {StaffService} from './staff.service';
import {StaffController} from './staff.controller';
import {StaffAuthController} from "./staff-auth.controller";

@Module({
    controllers: [StaffController, StaffAuthController, StaffInvitationController],
    providers: [StaffService],
})
export class StaffModule {
}