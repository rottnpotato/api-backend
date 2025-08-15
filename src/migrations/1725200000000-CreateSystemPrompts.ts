import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

export class CreateSystemPrompts1725200000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const tableExists = await queryRunner.hasTable('SystemPrompts');
    
    if (!tableExists) {
      try {
        // Create table
        await queryRunner.createTable(
          new Table({
            name: 'SystemPrompts',
            columns: [
              {
                name: 'Id',
                type: 'int',
                isPrimary: true,
                isGenerated: true,
                generationStrategy: 'increment',
              },
              {
                name: 'Content',
                type: 'text',
                isNullable: false,
              },
              {
                name: 'IsActive',
                type: 'boolean',
                default: true,
              },
              {
                name: 'CreatedAt',
                type: 'timestamp',
                default: 'CURRENT_TIMESTAMP',
              },
              {
                name: 'UpdatedAt',
                type: 'timestamp',
                default: 'CURRENT_TIMESTAMP',
                onUpdate: 'CURRENT_TIMESTAMP',
              },
              {
                name: 'UpdatedBy',
                type: 'varchar',
                isNullable: true,
              },
            ],
          }),
          true,
        );

        // Create index on IsActive column for fast retrieval of active prompt
        try {
          await queryRunner.createIndex(
            'SystemPrompts',
            new TableIndex({
              name: 'IDX_SYSTEM_PROMPTS_IS_ACTIVE',
              columnNames: ['IsActive'],
            })
          );
        } catch (error) {
          console.log('Index may already exist:', error.message);
        }

        // Verify table exists before inserting data
        const tableCreated = await queryRunner.hasTable('SystemPrompts');
        if (tableCreated) {
          // Insert default system prompt
          await queryRunner.query(`
            INSERT INTO "SystemPrompts" ("Content", "IsActive")
            VALUES ('You are a helpful AI assistant.', true)
          `);
        } else {
          console.log('Failed to create SystemPrompts table, skipping data insertion');
        }
      } catch (error) {
        console.log('Error during SystemPrompts migration:', error.message);
        throw error;
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const tableExists = await queryRunner.hasTable('SystemPrompts');
    
    if (tableExists) {
      try {
        await queryRunner.dropIndex('SystemPrompts', 'IDX_SYSTEM_PROMPTS_IS_ACTIVE');
      } catch (error) {
        console.log('Error dropping index:', error.message);
      }
      
      await queryRunner.dropTable('SystemPrompts');
    }
  }
} 