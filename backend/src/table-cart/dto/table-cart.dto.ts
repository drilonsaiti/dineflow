import {ArrayMaxSize, MaxLength, Max, IsArray, IsInt, IsOptional, IsString, Min} from 'class-validator';

export class AddCartItemDto {
    @IsString()
    tableToken!: string;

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

    @IsOptional()
    @IsString()
    @MaxLength(80)
    addedByLabel?: string;

    @IsArray()
    @IsString({each: true})
    @ArrayMaxSize(32)
    modifierOptionIds!: string[];

    @IsString()
    sessionToken!: string;
}

export class UpdateCartItemDto {
    @IsOptional()
    @IsInt()
    @Min(0) // 0 = remove
    @Max(99)
    quantity?: number;

    @IsOptional()
    @IsString()
    @MaxLength(500)
    note?: string;
}