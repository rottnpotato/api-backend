import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

export class CreateTokenBlacklistTable1725103000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Check if table exists
    const tableExists = await queryRunner.hasTable('TokenBlacklist');
    if (!tableExists) {
      await queryRunner.createTable(
        new Table({
          name: 'TokenBlacklist',
          columns: [
            {
              name: 'Id',
              type: 'uuid',
              isPrimary: true,
              generationStrategy: 'uuid',
              default: 'uuid_generate_v4()',
            },
            {
              name: 'Token',
              type: 'varchar',
              length: '500',
              isNullable: false,
            },
            {
              name: 'UserId',
              type: 'varchar',
              length: '36',
              isNullable: false,
            },
            {
              name: 'JwtId',
              type: 'varchar',
              length: '100',
              isNullable: false,
            },
            {
              name: 'CreatedAt',
              type: 'timestamp',
              default: 'CURRENT_TIMESTAMP',
            },
            {
              name: 'ExpiresAt',
              type: 'timestamp',
              isNullable: false,
            },
          ],
        }),
        true,
      );

      // Add index on Token column for faster lookups
      try {
        await queryRunner.createIndex(
          'TokenBlacklist',
          new TableIndex({
            name: 'IDX_TOKEN_BLACKLIST_TOKEN',
            columnNames: ['Token'],
          }),
        );
      } catch (error) {
        if (!error.message.includes('relation "IDX_TOKEN_BLACKLIST_TOKEN" already exists')) {
          throw error;
        }
      }

      // Add index on JwtId column for faster lookups
      try {
        await queryRunner.createIndex(
          'TokenBlacklist',
          new TableIndex({
            name: 'IDX_TOKEN_BLACKLIST_JWT_ID',
            columnNames: ['JwtId'],
          }),
        );
      } catch (error) {
        if (!error.message.includes('relation "IDX_TOKEN_BLACKLIST_JWT_ID" already exists')) {
          throw error;
        }
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const tableExists = await queryRunner.hasTable('TokenBlacklist');
    if (tableExists) {
      await queryRunner.dropIndex('TokenBlacklist', 'IDX_TOKEN_BLACKLIST_JWT_ID');
      await queryRunner.dropIndex('TokenBlacklist', 'IDX_TOKEN_BLACKLIST_TOKEN');
      await queryRunner.dropTable('TokenBlacklist');
    }
  }
}