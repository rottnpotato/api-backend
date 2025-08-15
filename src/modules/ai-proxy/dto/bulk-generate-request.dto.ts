import { 
  IsNotEmpty, 
  IsArray, 
  ValidateNested,
  ArrayMinSize
} from 'class-validator';
import { Type } from 'class-transformer';
import { GenerateRequestDto } from './generate-request.dto';

export class BulkGenerateRequestDto {
  @IsNotEmpty()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => GenerateRequestDto)
  Products: GenerateRequestDto[];
} 