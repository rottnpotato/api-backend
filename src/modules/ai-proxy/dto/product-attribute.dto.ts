import { IsArray, IsString, ValidateIf } from 'class-validator';

export class ProductAttributeDto {
  @IsString()
  name: string;

 // Only run @IsString() if `value` is a string
 @ValidateIf(o => typeof o.value === 'string')
 @IsString()
 // Only run @IsArray() + @IsString({ each: true }) if `value` is an array
 @ValidateIf(o => Array.isArray(o.value))
 @IsArray()
 @IsString({ each: true })
 values: string | string[];
}