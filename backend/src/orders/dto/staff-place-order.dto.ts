import { Type } from 'class-transformer';
import { ArrayMaxSize, MaxLength, Max, ArrayMinSize, IsArray, IsInt, IsOptional, IsString, IsUUID, Min, ValidateNested } from 'class-validator';

class StaffOrderItemModifierDto {
    @IsString()
    modifierOptionId!: string;
}

class StaffOrderItemDto {
    @IsString()
    menuItemId!: string;

    @IsInt()
    @Min(1)
    @Max(99)
    quantity!: number;

    @IsOptional()
    @IsString()
    @MaxLength(500)
    note?: string;

    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => StaffOrderItemModifierDto)
    @ArrayMaxSize(32)
    modifiers!: StaffOrderItemModifierDto[];
}

// No sessionToken, no tableToken — the staff member is authenticated and
// venue-scoped already (VenueScopeGuard), and picks the table directly by
// id rather than resolving it from a scanned QR link.
export class StaffPlaceOrderDto {
    @IsUUID()
    checkoutKey!: string;

    @IsString()
    tableId!: string;

    @IsArray()
    @ArrayMinSize(1)
    @ValidateNested({ each: true })
    @Type(() => StaffOrderItemDto)
    @ArrayMaxSize(100)
    items!: StaffOrderItemDto[];

    @IsOptional()
    @IsString()
    @MaxLength(100)
    customerName?: string;

    @IsOptional()
    @IsString()
    @MaxLength(500)
    note?: string;
}