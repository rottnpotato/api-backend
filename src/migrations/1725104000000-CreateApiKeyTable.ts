import {
  MigrationInterface,
  QueryRunner,
  Table,
  TableForeignKey,
} from 'typeorm';

export class CreateApiKeyTable1725104000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const tableExists = await queryRunner.hasTable('ApiKeys');
    
    if (!tableExists) {
      await queryRunner.createTable(
        new Table({
          name: 'ApiKeys',
          columns: [
            {
              name: 'Id',
              type: 'int',
              isPrimary: true,
              isGenerated: true,
              generationStrategy: 'increment',
            },
            {
              name: 'Key',
              type: 'varchar',
              length: '100',
              isUnique: true,
              isNullable: false,
            },
            {
              name: 'Name',
              type: 'varchar',
              length: '100',
              isNullable: false,
            },
            {
              name: 'UserId',
              type: 'uuid',
              isNullable: false,
            },
            {
              name: 'SubscriptionId',
              type: 'int',
              isNullable: true,
            },
            {
              name: 'MaxUsageLimit',
              type: 'int',
              default: 0,
              isNullable: false,
            },
            {
              name: 'CurrentUsage',
              type: 'int',
              default: 0,
              isNullable: false,
            },
            {
              name: 'ExpiryDate',
              type: 'timestamp',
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
              name: 'LastUsedAt',
              type: 'timestamp',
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
          'ApiKeys',
          'UserId'
        );
        
        if (!userForeignKeyExists) {
          await queryRunner.createForeignKey(
            'ApiKeys',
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
          'ApiKeys',
          'SubscriptionId'
        );
        
        if (!subscriptionForeignKeyExists) {
          await queryRunner.createForeignKey(
            'ApiKeys',
            new TableForeignKey({
              columnNames: ['SubscriptionId'],
              referencedColumnNames: ['Id'],
              referencedTableName: 'Subscriptions',
              onDelete: 'SET NULL',
            }),
          );
        }
      } catch (error) {
        console.log('Foreign key to Subscriptions table may already exist:', error.message);
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop foreign keys
    const table = await queryRunner.getTable('ApiKeys');

    if (table) {
      const userForeignKey = table.foreignKeys.find(
        (fk) => fk.columnNames.indexOf('UserId') !== -1,
      );
      const subscriptionForeignKey = table.foreignKeys.find(
        (fk) => fk.columnNames.indexOf('SubscriptionId') !== -1,
      );

      if (userForeignKey) {
        await queryRunner.dropForeignKey('ApiKeys', userForeignKey);
      }

      if (subscriptionForeignKey) {
        await queryRunner.dropForeignKey('ApiKeys', subscriptionForeignKey);
      }
    }

    // Drop table
    await queryRunner.dropTable('ApiKeys');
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
