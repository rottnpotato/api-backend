import { MigrationInterface, QueryRunner, Table, TableForeignKey } from 'typeorm';

/**
 * Migration Template
 * 
 * Filename format: {TIMESTAMP}-{MigrationName}.ts
 * Class name format: {MigrationName}{TIMESTAMP}
 * 
 * Example: 
 * - Filename: 1692345678912-CreateTableName.ts
 * - Class: export class CreateTableName1692345678912
 */
export class MigrationName1692345678912 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Check if table exists before creating
    const tableExists = await queryRunner.hasTable('TableName');
    
    if (!tableExists) {
      await queryRunner.createTable(
        new Table({
          name: 'TableName',
          columns: [
            {
              name: 'Id',
              type: 'uuid',
              isPrimary: true,
              default: 'uuid_generate_v4()',
            },
            {
              name: 'Name',
              type: 'varchar',
              length: '100',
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
      );

      // Add foreign key
      try {
        const foreignKeyExists = await this.checkForeignKeyExists(
          queryRunner,
          'TableName',
          'ForeignKeyColumn'
        );
        
        if (!foreignKeyExists) {
          await queryRunner.createForeignKey(
            'TableName',
            new TableForeignKey({
              columnNames: ['ForeignKeyColumn'],
              referencedColumnNames: ['Id'],
              referencedTableName: 'ReferencedTable',
              onDelete: 'CASCADE',
            }),
          );
        }
      } catch (error) {
        console.log('Foreign key error:', error.message);
      }

      // Add indexes
      try {
        await queryRunner.query(`
          CREATE INDEX IF NOT EXISTS idx_table_column ON "TableName"("ColumnName");
        `);
      } catch (error) {
        console.log('Index creation error:', error.message);
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const tableExists = await queryRunner.hasTable('TableName');
    
    if (tableExists) {
      // Drop table
      await queryRunner.dropTable('TableName');
    }
  }

  private async checkForeignKeyExists(
    queryRunner: QueryRunner,
    tableName: string,
    columnName: string
  ): Promise<boolean> {
    try {
      const table = await queryRunner.getTable(tableName);
      if (!table) return false;
      
      return table.foreignKeys.some(fk => 
        fk.columnNames.includes(columnName)
      );
    } catch (error) {
      return false;
    }
  }
} 