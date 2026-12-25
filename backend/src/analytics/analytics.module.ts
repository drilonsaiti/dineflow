import {Module} from '@nestjs/common';
import {AnalyticsService} from './analytics.service';
import {AnalyticsController} from './analytics.controller';
import {PublicWaitController} from './public-wait.controller';

@Module({
    controllers: [AnalyticsController, PublicWaitController],
    providers: [AnalyticsService],
})
export class AnalyticsModule {
}