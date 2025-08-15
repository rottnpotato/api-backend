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

@Entity({ name: 'ApiKeys', schema: 'public' })
export class ApiKeyEntity {
  @PrimaryGeneratedColumn({ name: 'Id' })
  Id: number;

  @Column({ name: 'Key', length: 100, unique: true })
  Key: string;

  @Column({ name: 'Name', length: 100 })
  Name: string;

  @ManyToOne(() => UserEntity)
  @JoinColumn({ name: 'UserId' })
  User: UserEntity;

  @Column({ name: 'UserId' })
  UserId: string;

  @ManyToOne(() => SubscriptionEntity, { nullable: true })
  @JoinColumn({ name: 'SubscriptionId' })
  Subscription: SubscriptionEntity;

  @Column({ name: 'SubscriptionId', nullable: true })
  SubscriptionId: number;

  @Column({ name: 'MaxUsageLimit', default: 0 })
  MaxUsageLimit: number;

  @Column({ name: 'CurrentUsage', default: 0 })
  CurrentUsage: number;

  @Column({ name: 'ExpiryDate', type: 'timestamp' })
  ExpiryDate: Date;

  @Column({ name: 'Status', length: 20, default: 'active' })
  Status: string;

  @Column({ name: 'LastUsedAt', type: 'timestamp', nullable: true })
  LastUsedAt: Date;

  @CreateDateColumn({ name: 'CreatedAt' })
  CreatedAt: Date;

  @UpdateDateColumn({ name: 'UpdatedAt' })
  UpdatedAt: Date;
}
