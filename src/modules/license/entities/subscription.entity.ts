import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity({ name: 'Subscriptions', schema: 'public' })
export class SubscriptionEntity {
  @PrimaryGeneratedColumn({ name: 'Id' })
  Id: number;

  @Column({ name: 'Name', length: 100 })
  Name: string;

  @Column({ name: 'Description', length: 500, nullable: true })
  Description: string;

  @Column({ name: 'PlanType', length: 50 })
  PlanType: string;

  @Column({ name: 'MaxTokens', default: 0 })
  MaxTokens: number;

  @Column({ name: 'Price', type: 'decimal', precision: 10, scale: 2, default: 0 })
  Price: number;

  @Column({ name: 'Currency', length: 3, default: 'USD' })
  Currency: string;

  @Column({ name: 'BillingCycle', length: 20, default: 'monthly' })
  BillingCycle: string;

  @Column({ name: 'IsActive', default: true })
  IsActive: boolean;

  @CreateDateColumn({ name: 'CreatedAt' })
  CreatedAt: Date;

  @UpdateDateColumn({ name: 'UpdatedAt' })
  UpdatedAt: Date;
}
