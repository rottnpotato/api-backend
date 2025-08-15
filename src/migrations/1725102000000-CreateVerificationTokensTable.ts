import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

export class CreateVerificationTokensTable1725102000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const verificationTokensTableExists = await queryRunner.hasTable('VerificationTokens');
    
    if (!verificationTokensTableExists) {
      await queryRunner.createTable(
        new Table({
          name: 'VerificationTokens',
          columns: [
            {
              name: 'Id',
              type: 'serial',
              isPrimary: true,
            },
            {
              name: 'Token',
              type: 'varchar',
              length: '255',
              isNullable: false,
            },
            {
              name: 'UserId',
              type: 'uuid',
              isNullable: false,
            },
            {
              name: 'Type',
              type: 'varchar',
              length: '20',
              default: "'email_verification'",
              isNullable: false,
            },
            {
              name: 'Used',
              type: 'boolean',
              default: 'false',
              isNullable: false,
            },
            {
              name: 'CreatedAt',
              type: 'timestamp',
              default: 'CURRENT_TIMESTAMP',
              isNullable: false,
            },
            {
              name: 'ExpiresAt',
              type: 'timestamp',
              isNullable: false,
            },
          ],
          foreignKeys: [
            {
              columnNames: ['UserId'],
              referencedTableName: 'Users',
              referencedColumnNames: ['Id'],
              onDelete: 'CASCADE',
            },
          ],
        }),
        true,
      );

      // Create indexes for faster lookups
      try {
        const tokenIndexExists = await this.indexExists(
          queryRunner, 
          'VerificationTokens', 
          'idx_verification_tokens_token'
        );
        
        if (!tokenIndexExists) {
          await queryRunner.createIndex(
            'VerificationTokens',
            new TableIndex({
              name: 'idx_verification_tokens_token',
              columnNames: ['Token'],
            }),
          );
        }
      } catch (error) {
        console.log('Index on Token may already exist:', error.message);
      }

      try {
        const userIdIndexExists = await this.indexExists(
          queryRunner, 
          'VerificationTokens', 
          'idx_verification_tokens_user_id'
        );
        
        if (!userIdIndexExists) {
          await queryRunner.createIndex(
            'VerificationTokens',
            new TableIndex({
              name: 'idx_verification_tokens_user_id',
              columnNames: ['UserId'],
            }),
          );
        }
      } catch (error) {
        console.log('Index on UserId may already exist:', error.message);
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const verificationTokensTableExists = await queryRunner.hasTable('VerificationTokens');
    
    if (verificationTokensTableExists) {
      // Drop indexes first
      try {
        await queryRunner.dropIndex('VerificationTokens', 'idx_verification_tokens_token');
      } catch (error) {
        console.log('Error dropping token index:', error.message);
      }
      
      try {
        await queryRunner.dropIndex('VerificationTokens', 'idx_verification_tokens_user_id');
      } catch (error) {
        console.log('Error dropping user ID index:', error.message);
      }
      
      // Then drop the table
      await queryRunner.dropTable('VerificationTokens');
    }
  }
  
  // Helper method to check if an index already exists
  private async indexExists(
    queryRunner: QueryRunner,
    tableName: string,
    indexName: string
  ): Promise<boolean> {
    const table = await queryRunner.getTable(tableName);
    if (!table) return false;
    
    return table.indices.some(index => index.name === indexName);
  }
} 