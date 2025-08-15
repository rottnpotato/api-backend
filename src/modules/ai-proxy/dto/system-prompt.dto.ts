import { IsNotEmpty, IsString, IsOptional, IsBoolean } from 'class-validator';

export class UpdateSystemPromptDto {
  @IsNotEmpty()
  @IsString()
  Content: string;

  @IsOptional()
  @IsBoolean()
  IsActive?: boolean;
}

export class SystemPromptResponseDto {
  Id: number;
  Content: string;
  IsActive: boolean;
  CreatedAt: Date;
  UpdatedAt: Date;
  UpdatedBy?: string;
} 