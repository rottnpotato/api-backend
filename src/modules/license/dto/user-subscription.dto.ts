import {
  IsNotEmpty,
  IsString,
  IsNumber,
  IsOptional,
  IsBoolean,
  IsDateString,
  IsUUID,
  IsEnum,
  Min,
} from 'class-validator';
import { PaymentMethodEnum } from '../entities/transaction.entity';

export enum SubscriptionStatusEnum {
  ACTIVE = 'active',
  PENDING = 'pending',
  EXPIRED = 'expired',
  CANCELLED = 'cancelled',
}

export class PurchaseSubscriptionDto {
  @IsNotEmpty()
  @IsNumber()
  SubscriptionPlanId: number;

  @IsOptional()
  @IsString()
  PaymentMethod?: string = PaymentMethodEnum.CREDIT_CARD;

  @IsOptional()
  @IsBoolean()
  AutoRenew?: boolean = false;
}

export class FreeTrialDto {
  @IsOptional()
  @IsBoolean()
  AutoRenew?: boolean = false;
}

export class AddTokensDto {
  @IsNotEmpty()
  @IsNumber()
  @Min(1, { message: 'Token count must be at least 1' })
  TokenCount: number;

  @IsOptional()
  @IsString()
  Note?: string;
  
  @IsNotEmpty()
  @IsString()
  UserId: string;

}

export class UserSubscriptionResponseDto {
  Id: number;
  UserId: string;
  SubscriptionPlanId: number;
  SubscriptionPlan: {
    Id: number;
    Name: string;
    Description: string;
    PlanType: string;
    MaxTokens: number;
    Price: number;
    Currency: string;
    BillingCycle: string;
  };
  StartDate: Date;
  EndDate: Date;
  TokensUsed: number;
  TokensRemaining: number;
  Status: string;
  PaymentId: string;
  PaymentMethod: string;
  AutoRenew: boolean;
  CreatedAt: Date;
  UpdatedAt: Date;
}

export class UpdateUserSubscriptionDto {
  @IsOptional()
  @IsEnum(SubscriptionStatusEnum)
  Status?: SubscriptionStatusEnum;

  @IsOptional()
  @IsDateString()
  EndDate?: string;

  @IsOptional()
  @IsNumber()
  TokensUsed?: number;

  @IsOptional()
  @IsNumber()
  TokensRemaining?: number;

  @IsOptional()
  @IsString()
  PaymentId?: string;

  @IsOptional()
  @IsString()
  PaymentMethod?: string;

  @IsOptional()
  @IsBoolean()
  AutoRenew?: boolean;
}

export class RestrictedUserSubscriptionUpdateDto {
  @IsOptional()
  @IsString()
  PaymentMethod?: string;

  @IsOptional()
  @IsBoolean()
  AutoRenew?: boolean;
}

export class SubscriptionUsageResponseDto {
  Id: number;
  SubscriptionPlanName: string;
  SubscriptionPlanType: string;
  MaxTokens: number;
  TokensUsed: number;
  TokensRemaining: number;
  PercentageUsed: number;
  StartDate: Date;
  EndDate: Date;
  Status: string;
}

export class BillingHistoryResponseDto {
  TransactionId: string;
  Amount: number;
  Currency: string;
  PaymentMethod: string;
  Status: string;
  Type: string;
  Description?: string;
  CreatedAt: Date;
  UserSubscriptionId: number;
  SubscriptionPlanName?: string;
} 