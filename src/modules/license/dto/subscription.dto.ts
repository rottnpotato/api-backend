import {
  IsNotEmpty,
  IsString,
  IsNumber,
  IsOptional,
  IsEnum,
  IsBoolean,
} from 'class-validator';

export enum BillingCycleEnum {
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  ANNUAL = 'annual',
  ONE_TIME = 'one_time',
}

export class CreateSubscriptionPlanDto {
  @IsNotEmpty()
  @IsString()
  Name: string;

  @IsOptional()
  @IsString()
  Description?: string;

  @IsNotEmpty()
  @IsString()
  PlanType: string;

  @IsNotEmpty()
  @IsNumber()
  MaxTokens: number;

  @IsNotEmpty()
  @IsNumber()
  Price: number;

  @IsOptional()
  @IsString()
  Currency?: string = 'USD';

  @IsOptional()
  @IsEnum(BillingCycleEnum)
  BillingCycle?: BillingCycleEnum = BillingCycleEnum.MONTHLY;

  @IsOptional()
  @IsBoolean()
  IsActive?: boolean = true;
}

export class UpdateSubscriptionPlanDto {
  @IsOptional()
  @IsString()
  Name?: string;

  @IsOptional()
  @IsString()
  Description?: string;

  @IsOptional()
  @IsString()
  PlanType?: string;

  @IsOptional()
  @IsNumber()
  MaxTokens?: number;

  @IsOptional()
  @IsNumber()
  Price?: number;

  @IsOptional()
  @IsString()
  Currency?: string;

  @IsOptional()
  @IsEnum(BillingCycleEnum)
  BillingCycle?: BillingCycleEnum;

  @IsOptional()
  @IsBoolean()
  IsActive?: boolean;
}

export class SubscriptionPlanResponseDto {
  Id: number;
  Name: string;
  Description: string;
  PlanType: string;
  MaxTokens: number;
  Price: number;
  Currency: string;
  BillingCycle: string;
  IsActive: boolean;
  CreatedAt: Date;
  UpdatedAt: Date;
}
