import { 
  IsNotEmpty, 
  IsArray, 
  ValidateNested,
  ArrayMinSize
} from 'class-validator';
import { Type } from 'class-transformer';
import { GenerateRequestDto } from './generate-request.dto';

export class BulkGenerateResponseDto {
  @IsNotEmpty()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => GenerateRequestDto)
  Products: GenerateRequestDto[];
  
  // Additional fields for bulk operation
  success: boolean;
  totalProcessed: number;
  failedItems?: {
    index: number;
    productId: number;
    error: string;
  }[];
} 