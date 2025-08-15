import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateTestUser1699087214955 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Check if a user already exists
    const userExists = await queryRunner.query(
      `SELECT * FROM "Users" WHERE "Id" = 1`,
    );

    if (!userExists || userExists.length === 0) {
      // Insert a test user
      await queryRunner.query(`
        INSERT INTO "Users" ("FirstName", "LastName", "Email", "Password", "Status", "CreatedAt", "UpdatedAt")
        VALUES (
          'Test',
          'User',
          'nnn@example.com',
          '$2b$10$Lnkd3JvGkxPV1wCqBakv4OLVTt0A.qkDgW8b0Eb5ydSUAUBz0U2vi', -- hashed password: 'test1234'
          'active',
          CURRENT_TIMESTAMP,
          CURRENT_TIMESTAMP
        )
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Remove the test user
    await queryRunner.query(`DELETE FROM "Users" WHERE "Id" = 1`);
  }
} 