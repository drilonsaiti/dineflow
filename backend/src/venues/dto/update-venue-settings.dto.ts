import {IsTimeZone} from 'class-validator';
import {SUPPORTED_CURRENCIES} from '../supported-currencies';
import {MENU_LANGUAGES} from '../../menu/menu-languages';
import {
    ArrayMaxSize,
    IsArray,
    IsBoolean,
    IsHexColor,
    IsIn,
    IsInt,
    IsNumber,
    IsOptional,
    IsString,
    IsUrl,
    Max,
    Min
} from 'class-validator';

export class UpdateVenueSettingsDto {
    @IsOptional()
    @IsIn(['restaurant', 'cafe', 'bar', 'other'])
    type?: string;

    @IsOptional()
    @IsUrl()
    logoUrl?: string;

    @IsOptional()
    @IsHexColor()
    brandColor?: string;

    @IsOptional()
    @IsIn(SUPPORTED_CURRENCIES)
    currency?: string;

    @IsOptional()
    @IsTimeZone()
    timezone?: string;

    @IsOptional()
    @IsUrl()
    staffAlertWebhookUrl?: string;

    @IsOptional()
    @IsInt()
    @Min(1)
    lateOrderThresholdMinutes?: number;

    @IsOptional()
    @IsInt()
    @Min(0)
    @Max(100)
    taxRatePercent?: number;

    @IsOptional()
    @IsBoolean()
    taxInclusive?: boolean;

    @IsOptional()
    @IsBoolean()
    autoPrintTickets?: boolean;



    @IsOptional()
    @IsNumber()
    latitude?: number;

    @IsOptional()
    @IsNumber()
    longitude?: number;

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(MENU_LANGUAGES.length)
    @IsIn(MENU_LANGUAGES, { each: true })
    supportedLanguages?: string[];
}