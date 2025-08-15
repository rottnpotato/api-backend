import { MigrationInterface, QueryRunner } from 'typeorm';

export class UpdateUserIdToUuid1723455678901 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // First, alter the VerificationTokens table to accept string IDs for UserId
    await queryRunner.query(`
      ALTER TABLE "public"."VerificationTokens" 
      ALTER COLUMN "UserId" TYPE VARCHAR(36);
    `);

    // Create a temporary backup of the Users table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "public"."Users_Backup" AS
      SELECT * FROM "public"."Users";
    `);

    // Now alter the Users table to use string IDs
    await queryRunner.query(`
      ALTER TABLE "public"."Users"
      ALTER COLUMN "Id" DROP DEFAULT,
      ALTER COLUMN "Id" TYPE VARCHAR(36);
    `);

    // You can drop the sequence that was used for auto-increment if it exists
    await queryRunner.query(`
      DROP SEQUENCE IF EXISTS "public"."Users_Id_seq";
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Restore the Users table from backup if needed
    await queryRunner.query(`
      CREATE SEQUENCE IF NOT EXISTS "public"."Users_Id_seq";
      ALTER TABLE "public"."Users" 
      ALTER COLUMN "Id" TYPE INTEGER USING CAST("Id" AS INTEGER),
      ALTER COLUMN "Id" SET DEFAULT nextval('"public"."Users_Id_seq"');
    `);

    // Restore the VerificationTokens table
    await queryRunner.query(`
      ALTER TABLE "public"."VerificationTokens" 
      ALTER COLUMN "UserId" TYPE INTEGER USING CAST("UserId" AS INTEGER);
    `);
    
    // Drop the backup table
    await queryRunner.query(`
      DROP TABLE IF EXISTS "public"."Users_Backup";
    `);
  }
} 