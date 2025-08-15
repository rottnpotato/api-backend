import {
  IsNotEmpty,
  IsString,
  IsNumber,
  IsOptional,
  IsUUID,
  IsEnum,
  IsJSON,
  IsPositive,
  ValidateNested,
  IsObject,
} from 'class-validator';
import { Type } from 'class-transformer';
import { 
  TransactionStatusEnum, 
  TransactionTypeEnum,
  PaymentMethodEnum
} from '../entities/transaction.entity';

export class BillingAddressDto {
  @IsOptional()
  @IsString()
  FirstName?: string;

  @IsOptional()
  @IsString()
  LastName?: string;

  @IsOptional()
  @IsString()
  AddressLine1?: string;

  @IsOptional()
  @IsString()
  AddressLine2?: string;

  @IsOptional()
  @IsString()
  City?: string;

  @IsOptional()
  @IsString()
  State?: string;

  @IsOptional()
  @IsString()
  PostalCode?: string;

  @IsOptional()
  @IsString()
  Country?: string;
}

export class CreateTransactionDto {
  @IsNotEmpty()
  @IsUUID()
  UserId: string;

  @IsOptional()
  @IsNumber()
  UserSubscriptionId?: number;

  @IsNotEmpty()
  @IsPositive()
  Amount: number;

  @IsOptional()
  @IsString()
  Currency?: string = 'USD';

  @IsNotEmpty()
  @IsString()
  PaymentMethod: string;

  @IsOptional()
  @IsEnum(TransactionTypeEnum)
  Type?: TransactionTypeEnum = TransactionTypeEnum.PURCHASE;

  @IsOptional()
  @IsString()
  Description?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => BillingAddressDto)
  BillingAddress?: BillingAddressDto;

  @IsOptional()
  @IsObject()
  MetaData?: object;
}

export class UpdateTransactionDto {
  @IsOptional()
  @IsEnum(TransactionStatusEnum)
  Status?: TransactionStatusEnum;

  @IsOptional()
  @IsString()
  PaymentProcessorId?: string;

  @IsOptional()
  @IsString()
  ErrorMessage?: string;

  @IsOptional()
  @IsObject()
  MetaData?: object;
}

export class TransactionResponseDto {
  Id: number;
  UserId: string;
  UserSubscriptionId?: number;
  TransactionId: string;
  PaymentProcessorId?: string;
  Amount: number;
  Currency: string;
  PaymentMethod: string;
  Status: TransactionStatusEnum;
  Type: TransactionTypeEnum;
  Description?: string;
  MetaData?: object;
  BillingAddress?: BillingAddressDto;
  ErrorMessage?: string;
  CreatedAt: Date;
  UpdatedAt: Date;
} 