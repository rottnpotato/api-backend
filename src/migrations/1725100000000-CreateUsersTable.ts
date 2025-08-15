import { MigrationInterface, QueryRunner, Table } from 'typeorm';
export class CreateUsersTable1725100000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    const usersTableExists = await queryRunner.hasTable('Users');
    
    if (!usersTableExists) {
      await queryRunner.createTable(
        new Table({
          name: 'Users',
          columns: [
            {
              name: 'Id',
              type: 'uuid',
              isPrimary: true,
              default: 'uuid_generate_v4()',
            },
            {
              name: 'FirstName',
              type: 'varchar',
              length: '100',
              isNullable: false,
            },
            {
              name: 'LastName',
              type: 'varchar',
              length: '100',
              isNullable: false,
            },
            {
              name: 'Email',
              type: 'varchar',
              length: '255',
              isNullable: false,
              isUnique: true,
            },
            {
              name: 'Password',
              type: 'varchar',
              length: '255',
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
        
      
        await queryRunner.query(`
          INSERT INTO "Users" ("FirstName", "LastName", "Email", "Password", "Status")
          VALUES ('Admin', 'User', 'admin@example.com', '$2b$10$MgoIsmvY0h.0ckbqHWSSfevzIXAOWx7kRs8xzKicM6QZbfbWi5/cS', 'active')
        `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // We don't want to drop the Users table by default since it may contain important data
    // If you really want to drop it, uncomment the line below
    // await queryRunner.dropTable('Users');
  }
} 