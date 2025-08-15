import { 
  Entity, 
  Column, 
  PrimaryGeneratedColumn, 
  CreateDateColumn,
  Index
} from 'typeorm';

@Entity('TokenBlacklist')
export class TokenBlacklistEntity {
  @PrimaryGeneratedColumn('uuid')
  Id: string;

  @Column({ type: 'varchar', length: 500 })
  @Index()
  Token: string;

  @Column({ type: 'varchar', length: 36 })
  UserId: string;

  @Column({ type: 'varchar', length: 100 })
  JwtId: string;

  @CreateDateColumn()
  CreatedAt: Date;

  @Column({ type: 'timestamp' })
  ExpiresAt: Date;
} 