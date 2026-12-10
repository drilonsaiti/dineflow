import {PrinterController} from './printer.controller';
import {Module} from '@nestjs/common';
import {PrinterService} from './printer.service';

@Module({
    controllers: [PrinterController],
    providers: [PrinterService],
    exports: [PrinterService],
})
export class PrinterModule {
}