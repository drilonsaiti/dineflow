import {Body, Controller, Param, ParseUUIDPipe, Post} from '@nestjs/common';
import {CurrentUser} from '../common/current-user.decorator';
import {AuthenticatedUser} from '../auth/supabase-jwt.strategy';
import {AcceptInviteDto} from './dto/invite-staff.dto';
import {StaffService} from './staff.service';

@Controller('staff-invitations')
export class StaffInvitationController {
    constructor(private readonly staff: StaffService) {}

    @Post(':id/accept')
    accept(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser, @Body() dto: AcceptInviteDto) {
        return this.staff.acceptInvite(id, user.id, user.email, dto.pin);
    }
}
