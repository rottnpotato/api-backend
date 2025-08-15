import {
  IsNotEmpty,
  IsString,
  IsUrl,
  IsOptional,
  IsNumber,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { BaseAiRequest } from '../../../common/interfaces/ai-request.interface';
import { ProductAttributeDto } from './product-attribute.dto';
import { Type } from 'class-transformer';

export class GenerateRequestDto implements BaseAiRequest {
  @IsOptional()
  @IsString()
  site_url: string;

  @IsOptional()
  usageMetadata?: {};

  @IsOptional()
  @IsString()
  persona: string;

  @IsOptional()
  @IsString()
  language: string;

  @IsNotEmpty()
  @IsNumber()
  productId: number;

  @IsOptional()
  @IsString()
  productTitle: string;

  @IsOptional()
  @IsString()
  productLongDescription: string;

  @IsOptional()
  @IsString()
  productShortDescription: string;

  @IsOptional()
  @IsArray()
  productCategories: string[];

  @IsOptional()
  @IsArray()
  productTags: string[];

  @IsOptional()     
  @IsArray()         
  @ValidateNested({ each: true }) 
  @Type(() => ProductAttributeDto)
  productAttributes?: ProductAttributeDto[];

  @IsOptional()
  productImage: string | string[];

  @IsOptional()
  @IsString()
  productDescriptionType: string;

  @IsNotEmpty()
  @IsString()
  userId: string;

  @IsNotEmpty()
  @IsString()
  currentDomain: string;

  @IsOptional()
  @IsString()
  model_preference?: string;

  @IsOptional()
  @IsString()
  provider_preference?: string;

  @IsOptional()
  @IsString()
  plugin_version?: string;

  // New fields for additional content generation options
  @IsOptional()
  @IsString()
  metaDescription?: string;
  
  @IsOptional()
  @IsString()
  salesCopy?: string;
  
  @IsOptional()
  @IsString()
  regularPrice?: string;
}
