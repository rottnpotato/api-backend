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
import { SubscriptionEntity } from './subscription.entity';

@Entity({ name: 'UserSubscriptions', schema: 'public' })
export class UserSubscriptionEntity {
  @PrimaryGeneratedColumn({ name: 'Id' })
  Id: number;

  @ManyToOne(() => UserEntity)
  @JoinColumn({ name: 'UserId' })
  User: UserEntity;

  @Column({ name: 'UserId' })
  UserId: string;

  @ManyToOne(() => SubscriptionEntity)
  @JoinColumn({ name: 'SubscriptionPlanId' })
  SubscriptionPlan: SubscriptionEntity;

  @Column({ name: 'SubscriptionPlanId' })
  SubscriptionPlanId: number;

  @Column({ name: 'StartDate', type: 'timestamp' })
  StartDate: Date;

  @Column({ name: 'EndDate', type: 'timestamp', nullable: true })
  EndDate: Date;

  @Column({ name: 'TokensUsed', default: 0 })
  TokensUsed: number;

  @Column({ name: 'TokensRemaining', default: 0 })
  TokensRemaining: number;

  @Column({ name: 'Status', length: 20, default: 'active' })
  Status: string;

  @Column({ name: 'PaymentId', length: 100, nullable: true })
  PaymentId: string;

  @Column({ name: 'PaymentMethod', length: 50, nullable: true })
  PaymentMethod: string;

  @Column({ name: 'AutoRenew', default: false })
  AutoRenew: boolean;

  @CreateDateColumn({ name: 'CreatedAt' })
  CreatedAt: Date;

  @UpdateDateColumn({ name: 'UpdatedAt' })
  UpdatedAt: Date;
} 