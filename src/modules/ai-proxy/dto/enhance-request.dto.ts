import { IsNotEmpty, IsString, IsUrl, IsOptional } from 'class-validator';
import { BaseAiRequest } from '../../../common/interfaces/ai-request.interface';

export class EnhanceRequestDto implements BaseAiRequest {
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
  enhancement_type: string;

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

  @IsOptional()
  @IsString()
  enhancement_prompt?: string;

  @IsOptional()
  @IsString()
  current_description?: string;

  @IsOptional()
  @IsString()
  current_short_description?: string;

  @IsOptional()
  @IsString()
  current_name?: string;
}
