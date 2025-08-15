import {
  IsNotEmpty,
  IsString,
  IsNumber,
  IsOptional,
  IsEnum,
  IsDate,
  IsDateString,
} from 'class-validator';

export enum ApiKeyStatusEnum {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  EXPIRED = 'expired',
  REVOKED = 'revoked',
}

export class CreateApiKeyDto {
  @IsNotEmpty()
  @IsString()
  Name: string;

  @IsNotEmpty()
  @IsString()
  UserId: string;

  @IsOptional()
  @IsNumber()
  SubscriptionId?: number;

  @IsOptional()
  @IsNumber()
  MaxUsageLimit?: number;

  @IsOptional()
  @IsDateString()
  ExpiryDate?: string;
}

export class UpdateApiKeyDto {
  @IsOptional()
  @IsString()
  Name?: string;

  @IsOptional()
  @IsNumber()
  SubscriptionId?: number;

  @IsOptional()
  @IsNumber()
  MaxUsageLimit?: number;

  @IsOptional()
  @IsDateString()
  ExpiryDate?: string;

  @IsOptional()
  @IsEnum(ApiKeyStatusEnum)
  Status?: ApiKeyStatusEnum;
}

export class ApiKeyResponseDto {
  Id: number;
  Key: string;
  Name: string;
  UserId: string;
  SubscriptionId?: number;
  MaxUsageLimit: number;
  CurrentUsage: number;
  ExpiryDate: Date;
  Status: string;
  LastUsedAt?: Date;
  CreatedAt: Date;
  UpdatedAt: Date;
  Subscription?: {
    Name: string;
    PlanType: string;
    MaxRequests: number;
  };
}

export class ApiKeyValidationResponseDto {
  IsValid: boolean;
  Message: string;
  UsageLeft?: number;
  ExpiryDate?: Date;
  Key?: string;
  Status?: string;
}
