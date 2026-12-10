import {MaxLength, IsNumber, IsOptional, IsString, IsUUID, Matches} from 'class-validator';

export class PlaceOrderDto {
    @IsUUID()
    checkoutKey!: string;
    @Matches(/^[a-f0-9]{64}$/)
    cartVersion!: string;

    @IsString()
    tableToken!: string;

    @IsOptional()
    @IsString()
    @MaxLength(100)
    customerName?: string;

    @IsOptional()
    @IsString()
    @MaxLength(40)
    customerPhone?: string;

    @IsOptional()
    @IsString()
    @MaxLength(500)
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