import {Injectable, Logger} from '@nestjs/common';
import {Cron, CronExpression} from '@nestjs/schedule';
import {PrismaService} from '../prisma/prisma.service';

/** Close expired visit records between requests. */
@Injectable()
export class SessionExpiryService {
    private readonly logger = new Logger(SessionExpiryService.name);

    constructor(private readonly prisma: PrismaService) {
    }

    @Cron(CronExpression.EVERY_10_MINUTES)
    async expireStaleSessions() {
        const {count} = await this.prisma.tableSession.updateMany({
            where: {status: 'ACTIVE', expiresAt: {lt: new Date()}},
            data: {status: 'CLOSED', closedAt: new Date()},
        });
        if (count > 0) this.logger.log(`Closed ${count} expired table session(s)`);
    }
}