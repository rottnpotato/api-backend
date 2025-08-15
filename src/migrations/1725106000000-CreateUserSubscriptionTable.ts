import { MigrationInterface, QueryRunner, Table, TableForeignKey } from 'typeorm';

export class CreateUserSubscriptionTable1725106000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const tableExists = await queryRunner.hasTable('UserSubscriptions');
    
    if (!tableExists) {
      await queryRunner.createTable(
        new Table({
          name: 'UserSubscriptions',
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
              name: 'SubscriptionPlanId',
              type: 'int',
              isNullable: false,
            },
            {
              name: 'StartDate',
              type: 'timestamp',
              default: 'CURRENT_TIMESTAMP',
              isNullable: false,
            },
            {
              name: 'EndDate',
              type: 'timestamp',
              isNullable: true,
            },
            {
              name: 'TokensUsed',
              type: 'int',
              default: 0,
              isNullable: false,
            },
            {
              name: 'TokensRemaining',
              type: 'int',
              default: 0,
              isNullable: false,
            },
            {
              name: 'Status',
              type: 'varchar',
              length: '20',
              default: "'active'",
              isNullable: false,
            },
            {
              name: 'PaymentId',
              type: 'varchar',
              length: '100',
              isNullable: true,
            },
            {
              name: 'PaymentMethod',
              type: 'varchar',
              length: '50',
              isNullable: true,
            },
            {
              name: 'AutoRenew',
              type: 'boolean',
              default: false,
              isNullable: false,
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
          'UserSubscriptions',
          'UserId'
        );
        
        if (!userForeignKeyExists) {
          await queryRunner.createForeignKey(
            'UserSubscriptions',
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

      // Add foreign key to Subscriptions table
      try {
        const subscriptionForeignKeyExists = await this.checkForeignKeyExists(
          queryRunner,
          'UserSubscriptions',
          'SubscriptionPlanId'
        );
        
        if (!subscriptionForeignKeyExists) {
          await queryRunner.createForeignKey(
            'UserSubscriptions',
            new TableForeignKey({
              columnNames: ['SubscriptionPlanId'],
              referencedColumnNames: ['Id'],
              referencedTableName: 'Subscriptions',
              onDelete: 'CASCADE',
            }),
          );
        }
      } catch (error) {
        console.log('Foreign key to Subscriptions table may already exist:', error.message);
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop foreign keys first
    const table = await queryRunner.getTable('UserSubscriptions');
    if (table) {
      const foreignKeys = table.foreignKeys;
      for (const foreignKey of foreignKeys) {
        await queryRunner.dropForeignKey('UserSubscriptions', foreignKey);
      }
    }
    
    // Drop the table
    await queryRunner.dropTable('UserSubscriptions');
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