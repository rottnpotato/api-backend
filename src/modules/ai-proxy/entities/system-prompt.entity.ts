import { Column, Entity, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('SystemPrompts')
export class SystemPromptEntity {
  @PrimaryGeneratedColumn()
  Id: number;
  
  @Column('text')
  Content: string;
  
  @Column('boolean', { default: true })
  IsActive: boolean;
  
  @CreateDateColumn()
  CreatedAt: Date;
  
  @UpdateDateColumn()
  UpdatedAt: Date;
  
  @Column({ nullable: true })
  UpdatedBy: string;
} 