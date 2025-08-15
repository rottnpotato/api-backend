import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { UserEntity } from './user.entity';

@Entity({ name: 'VerificationTokens', schema: 'public' })
export class VerificationTokenEntity {
  @PrimaryGeneratedColumn({ name: 'Id' })
  Id: number;

  @Column({ name: 'Token', length: 255 })
  @Index()
  Token: string;

  @Column({ name: 'UserId', length: 36 })
  @Index()
  UserId: string;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'UserId' })
  User: UserEntity;

  @Column({
    name: 'Type',
    type: 'varchar',
    length: 20,
    default: 'email_verification',
  })
  Type: string;

  @Column({ name: 'Used', type: 'boolean', default: false })
  Used: boolean;

  @CreateDateColumn({ name: 'CreatedAt' })
  CreatedAt: Date;

  @Column({ name: 'ExpiresAt', type: 'timestamp' })
  ExpiresAt: Date;
}
