import {IsNumber, IsOptional, IsString, IsUUID, Matches} from 'class-validator';

export class PlaceOrderDto {
    @IsUUID()
    checkoutKey!: string;
    @Matches(/^[a-f0-9]{64}$/)
    cartVersion!: string;

    @IsString()
    tableToken!: string;

    @IsOptional()
    @IsString()
    customerName?: string;

    @IsOptional()
    @IsString()
    customerPhone?: string;

    @IsOptional()
    @IsString()
    note?: string;

    @IsString()
    sessionToken!: string;

    @IsOptional()
    @IsNumber()
    customerLatitude?: number;

    @IsOptional()
    @IsNumber()
    customerLongitude?: number;
}