import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddRoleColumnToUsers1725109000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Check if the table exists
    const tableExists = await queryRunner.hasTable('Users');
    if (!tableExists) {
      return;
    }
    
    // Check if the Role column already exists
    const table = await queryRunner.getTable('Users');
    if (table) {
      const roleColumn = table.findColumnByName('Role');

      if (!roleColumn) {
        await queryRunner.addColumn(
          'Users',
          new TableColumn({
            name: 'Role',
            type: 'varchar',
            length: '20',
            default: "'user'",
            isNullable: false,
          }),
        );

        // Set the existing admin user to have admin role
        await queryRunner.query(`
          UPDATE "Users" 
          SET "Role" = 'admin' 
          WHERE "Email" = 'admin@example.com'
        `);
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const tableExists = await queryRunner.hasTable('Users');
    if (tableExists) {
      await queryRunner.dropColumn('Users', 'Role');
    }
  }
} 