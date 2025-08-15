import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { UserEntity } from '../../auth/entities/user.entity';
import { UserSubscriptionEntity } from './user-subscription.entity';

export enum TransactionStatusEnum {
  PENDING = 'pending',
  COMPLETED = 'completed',
  FAILED = 'failed',
  REFUNDED = 'refunded',
  PARTIALLY_REFUNDED = 'partially_refunded',
  CANCELLED = 'cancelled',
}

export enum TransactionTypeEnum {
  PURCHASE = 'purchase',
  RENEWAL = 'renewal',
  REFUND = 'refund',
  UPGRADE = 'upgrade',
  DOWNGRADE = 'downgrade',
  CANCELLATION = 'cancellation',
  TOKENS_ADDED = 'tokens_added',
}

export enum PaymentMethodEnum {
  CREDIT_CARD = 'credit_card',
  PAYPAL = 'paypal',
  BANK_TRANSFER = 'bank_transfer',
  CRYPTO = 'crypto',
  ADMIN = 'admin',
}

@Entity({ name: 'Transactions', schema: 'public' })
export class TransactionEntity {
  @PrimaryGeneratedColumn({ name: 'Id' })
  Id: number;

  @ManyToOne(() => UserEntity)
  @JoinColumn({ name: 'UserId' })
  User: UserEntity;

  @Column({ name: 'UserId' })
  UserId: string;

  @ManyToOne(() => UserSubscriptionEntity, { nullable: true })
  @JoinColumn({ name: 'UserSubscriptionId' })
  UserSubscription: UserSubscriptionEntity;

  @Column({ name: 'UserSubscriptionId', nullable: true })
  UserSubscriptionId: number;

  @Column({ name: 'TransactionId', length: 100, unique: true })
  TransactionId: string;

  @Column({ name: 'PaymentProcessorId', length: 100, nullable: true })
  PaymentProcessorId: string;

  @Column({ name: 'Amount', type: 'decimal', precision: 10, scale: 2 })
  Amount: number;

  @Column({ name: 'Currency', length: 3, default: 'USD' })
  Currency: string;

  @Column({ name: 'PaymentMethod', length: 50 })
  PaymentMethod: string;

  @Column({ 
    name: 'Status', 
    type: 'enum', 
    enum: TransactionStatusEnum, 
    default: TransactionStatusEnum.PENDING 
  })
  Status: TransactionStatusEnum;

  @Column({ 
    name: 'Type', 
    type: 'enum', 
    enum: TransactionTypeEnum, 
    default: TransactionTypeEnum.PURCHASE 
  })
  Type: TransactionTypeEnum;

  @Column({ name: 'Description', length: 500, nullable: true })
  Description: string;

  @Column({ name: 'MetaData', type: 'jsonb', nullable: true })
  MetaData: object;

  @Column({ name: 'BillingAddress', type: 'jsonb', nullable: true })
  BillingAddress: object;

  @Column({ name: 'ErrorMessage', length: 500, nullable: true })
  ErrorMessage: string;

  @CreateDateColumn({ name: 'CreatedAt' })
  CreatedAt: Date;

  @UpdateDateColumn({ name: 'UpdatedAt' })
  UpdatedAt: Date;
} 