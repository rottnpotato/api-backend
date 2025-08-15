import {
  Entity,
  Column,
  PrimaryColumn,
  CreateDateColumn,
  UpdateDateColumn,
  BeforeInsert,
} from 'typeorm';
import { v4 as uuidv4 } from 'uuid';

@Entity({ name: 'Users', schema: 'public' })
export class UserEntity {
  @PrimaryColumn({ name: 'Id', length: 36 })
  Id: string;

  @Column({ name: 'FirstName', length: 100 })
  FirstName: string;

  @Column({ name: 'LastName', length: 100 })
  LastName: string;

  @Column({ name: 'Email', length: 255, unique: true })
  Email: string;

  @Column({ name: 'Password', length: 255 })
  Password: string;

  @Column({ name: 'Status', length: 20, default: 'active' })
  Status: string;

  @Column({ name: 'Role', length: 20, default: 'user' })
  Role: string;

  @Column({ name: 'GoogleId', length: 255, nullable: true })
  GoogleId: string;

  @Column({ name: 'HasUsedFreeTrial', default: false })
  HasUsedFreeTrial: boolean;

  @CreateDateColumn({ name: 'CreatedAt' })
  CreatedAt: Date;

  @UpdateDateColumn({ name: 'UpdatedAt' })
  UpdatedAt: Date;

  @BeforeInsert()
  generateId() {
    if (!this.Id) {
      this.Id = uuidv4();
    }
  }
}
