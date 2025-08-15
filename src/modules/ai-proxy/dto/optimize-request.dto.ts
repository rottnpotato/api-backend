import { IsNotEmpty, IsString, IsUrl, IsOptional } from 'class-validator';
import { BaseAiRequest } from '../../../common/interfaces/ai-request.interface';

export class OptimizeRequestDto implements BaseAiRequest {
  @IsNotEmpty()
  @IsString()
  license_key: string;

  @IsNotEmpty()
  @IsString()
  @IsUrl({ require_tld: false })
  site_url: string;

  @IsNotEmpty()
  @IsString()
  content: string;

  @IsNotEmpty()
  @IsString()
  improvement_type: string;

  @IsOptional()
  @IsString()
  language: string;

  @IsOptional()
  @IsString()
  model_preference?: string;

  @IsOptional()
  @IsString()
  provider_preference?: string;

  @IsOptional()
  @IsString()
  plugin_version?: string;
}
