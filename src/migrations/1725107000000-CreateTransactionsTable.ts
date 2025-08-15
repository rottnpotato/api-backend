import { MigrationInterface, QueryRunner, Table, TableForeignKey } from 'typeorm';
import { TransactionStatusEnum, TransactionTypeEnum } from '../modules/license/entities/transaction.entity';

export class CreateTransactionsTable1725107000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create enum types first
    try {
      await queryRunner.query(`
        DO $$
        BEGIN
          IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'transaction_status_enum') THEN
            CREATE TYPE transaction_status_enum AS ENUM (
              'pending', 'completed', 'failed', 'refunded', 'partially_refunded', 'cancelled'
            );
          END IF;
          
          IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'transaction_type_enum') THEN
            CREATE TYPE transaction_type_enum AS ENUM (
              'purchase', 'renewal', 'refund', 'upgrade', 'downgrade', 'cancellation'
            );
          END IF;
        END$$;
      `);
    } catch (error) {
      console.log('Enum types may already exist:', error.message);
    }

    const tableExists = await queryRunner.hasTable('Transactions');
    
    if (!tableExists) {
      await queryRunner.createTable(
        new Table({
          name: 'Transactions',
          columns: [
            {
              name: 'Id',
              type: 'int',
              isPrimary: true,
              isGenerated: true,
              generationStrategy: 'increment',
            },
            {
              name: 'UserId',
              type: 'uuid',
              isNullable: false,
            },
            {
              name: 'UserSubscriptionId',
              type: 'int',
              isNullable: true,
            },
            {
              name: 'TransactionId',
              type: 'varchar',
              length: '100',
              isNullable: false,
              isUnique: true,
            },
            {
              name: 'PaymentProcessorId',
              type: 'varchar',
              length: '100',
              isNullable: true,
            },
            {
              name: 'Amount',
              type: 'decimal',
              precision: 10,
              scale: 2,
              isNullable: false,
            },
            {
              name: 'Currency',
              type: 'varchar',
              length: '3',
              default: "'USD'",
              isNullable: false,
            },
            {
              name: 'PaymentMethod',
              type: 'varchar',
              length: '50',
              isNullable: false,
            },
            {
              name: 'Status',
              type: 'transaction_status_enum',
              default: "'pending'",
              isNullable: false,
            },
            {
              name: 'Type',
              type: 'transaction_type_enum',
              default: "'purchase'",
              isNullable: false,
            },
            {
              name: 'Description',
              type: 'varchar',
              length: '500',
              isNullable: true,
            },
            {
              name: 'MetaData',
              type: 'jsonb',
              isNullable: true,
            },
            {
              name: 'BillingAddress',
              type: 'jsonb',
              isNullable: true,
            },
            {
              name: 'ErrorMessage',
              type: 'varchar',
              length: '500',
              isNullable: true,
            },
            {
              name: 'CreatedAt',
              type: 'timestamp',
              default: 'CURRENT_TIMESTAMP',
              isNullable: false,
            },
            {
              name: 'UpdatedAt',
              type: 'timestamp',
              default: 'CURRENT_TIMESTAMP',
              onUpdate: 'CURRENT_TIMESTAMP',
              isNullable: false,
            },
          ],
        }),
        true,
      );

      // Add foreign key to Users table
      try {
        const userForeignKeyExists = await this.checkForeignKeyExists(
          queryRunner,
          'Transactions',
          'UserId'
        );
        
        if (!userForeignKeyExists) {
          await queryRunner.createForeignKey(
            'Transactions',
            new TableForeignKey({
              columnNames: ['UserId'],
              referencedColumnNames: ['Id'],
              referencedTableName: 'Users',
              onDelete: 'CASCADE',
            }),
          );
        }
      } catch (error) {
        console.log('Foreign key to Users table may already exist:', error.message);
      }

      // Add foreign key to UserSubscriptions table
      try {
        const subscriptionForeignKeyExists = await this.checkForeignKeyExists(
          queryRunner,
          'Transactions',
          'UserSubscriptionId'
        );
        
        if (!subscriptionForeignKeyExists) {
          await queryRunner.createForeignKey(
            'Transactions',
            new TableForeignKey({
              columnNames: ['UserSubscriptionId'],
              referencedColumnNames: ['Id'],
              referencedTableName: 'UserSubscriptions',
              onDelete: 'SET NULL',
            }),
          );
        }
      } catch (error) {
        console.log('Foreign key to UserSubscriptions table may already exist:', error.message);
      }

      // Add indexes for faster queries
      try {
        await queryRunner.query(`
          CREATE INDEX IF NOT EXISTS idx_transactions_user_id ON "Transactions"("UserId");
          CREATE INDEX IF NOT EXISTS idx_transactions_subscription_id ON "Transactions"("UserSubscriptionId");
          CREATE INDEX IF NOT EXISTS idx_transactions_status ON "Transactions"("Status");
          CREATE INDEX IF NOT EXISTS idx_transactions_created_at ON "Transactions"("CreatedAt");
        `);
      } catch (error) {
        console.log('One or more indexes may already exist:', error.message);
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const tableExists = await queryRunner.hasTable('Transactions');
    
    if (tableExists) {
      // Drop indexes
      try {
        await queryRunner.query(`
          DROP INDEX IF EXISTS idx_transactions_user_id;
          DROP INDEX IF EXISTS idx_transactions_subscription_id;
          DROP INDEX IF EXISTS idx_transactions_status;
          DROP INDEX IF EXISTS idx_transactions_created_at;
        `);
      } catch (error) {
        console.log('Error dropping indexes:', error.message);
      }

      // Drop foreign keys first
      const table = await queryRunner.getTable('Transactions');
      if (table) {
        const foreignKeys = table.foreignKeys;
        for (const foreignKey of foreignKeys) {
          try {
            await queryRunner.dropForeignKey('Transactions', foreignKey);
          } catch (error) {
            console.log(`Error dropping foreign key ${foreignKey.name}:`, error.message);
          }
        }
      }
      
      // Drop the table
      try {
        await queryRunner.dropTable('Transactions');
      } catch (error) {
        console.log('Error dropping Transactions table:', error.message);
      }

      // Drop enum types
      try {
        await queryRunner.query(`
          DROP TYPE IF EXISTS transaction_status_enum;
          DROP TYPE IF EXISTS transaction_type_enum;
        `);
      } catch (error) {
        console.log('Error dropping enum types:', error.message);
      }
    }
  }
  
  // Helper method to check if a foreign key already exists
  private async checkForeignKeyExists(
    queryRunner: QueryRunner,
    tableName: string,
    columnName: string
  ): Promise<boolean> {
    const table = await queryRunner.getTable(tableName);
    if (!table) return false;
    
    return table.foreignKeys.some(fk => 
      fk.columnNames.includes(columnName)
    );
  }
} 