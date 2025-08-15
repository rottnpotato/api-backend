import { MigrationInterface, QueryRunner } from 'typeorm';
import { randomInt } from 'crypto';

export class UpdateUserIdToRandomInt1723456789012 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create a temporary backup of the Users table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "public"."Users_Backup" AS
      SELECT * FROM "public"."Users";
    `);

    // First, let's drop foreign key constraints to allow table structure modifications
    await queryRunner.query(`
      ALTER TABLE "public"."VerificationTokens" DROP CONSTRAINT IF EXISTS "FK_VerificationTokens_Users";
      ALTER TABLE "public"."ApiKeys" DROP CONSTRAINT IF EXISTS "FK_ApiKeys_Users";
    `);

    // Generate a mapping of old string IDs to new random integer IDs
    const users = await queryRunner.query(`SELECT "Id", "Email" FROM "public"."Users"`);
    const idMapping = {};
    
    // For each user, assign a random integer ID
    for (const user of users) {
      idMapping[user.Id] = randomInt(100000, 999999999);
    }
    
    // Create temp table with new schema for Users
    await queryRunner.query(`
      CREATE TABLE "public"."Users_New" (
        "Id" INTEGER PRIMARY KEY,
        "FirstName" VARCHAR(100) NOT NULL,
        "LastName" VARCHAR(100) NOT NULL,
        "Email" VARCHAR(255) NOT NULL UNIQUE,
        "Password" VARCHAR(255) NOT NULL,
        "Status" VARCHAR(20) NOT NULL DEFAULT 'active',
        "CreatedAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "UpdatedAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    
    // Insert data into the new table with new IDs
    for (const user of users) {
      const newId = idMapping[user.Id];
      await queryRunner.query(`
        INSERT INTO "public"."Users_New" ("Id", "FirstName", "LastName", "Email", "Password", "Status", "CreatedAt", "UpdatedAt")
        SELECT ${newId}, "FirstName", "LastName", "Email", "Password", "Status", "CreatedAt", "UpdatedAt"
        FROM "public"."Users" WHERE "Id" = '${user.Id}';
      `);
    }
    
    // Update related tables to use the new IDs
    // Update VerificationTokens
    await queryRunner.query(`
      ALTER TABLE "public"."VerificationTokens"
      ALTER COLUMN "UserId" TYPE INTEGER USING NULL;
    `);
    
    const verificationTokens = await queryRunner.query(`SELECT "Id", "UserId" FROM "public"."VerificationTokens"`);
    for (const token of verificationTokens) {
      if (token.UserId && idMapping[token.UserId]) {
        await queryRunner.query(`
          UPDATE "public"."VerificationTokens" 
          SET "UserId" = ${idMapping[token.UserId]}
          WHERE "Id" = ${token.Id};
        `);
      }
    }
    
    // Update ApiKeys
    await queryRunner.query(`
      ALTER TABLE "public"."ApiKeys"
      ALTER COLUMN "UserId" TYPE INTEGER USING NULL;
    `);
    
    const apiKeys = await queryRunner.query(`SELECT "Id", "UserId" FROM "public"."ApiKeys"`);
    for (const key of apiKeys) {
      if (key.UserId && idMapping[key.UserId]) {
        await queryRunner.query(`
          UPDATE "public"."ApiKeys" 
          SET "UserId" = ${idMapping[key.UserId]}
          WHERE "Id" = ${key.Id};
        `);
      }
    }
    
    // Replace the old Users table with the new one
    await queryRunner.query(`
      DROP TABLE "public"."Users";
      ALTER TABLE "public"."Users_New" RENAME TO "Users";
    `);
    
    // Recreate the foreign key constraints
    await queryRunner.query(`
      ALTER TABLE "public"."VerificationTokens"
      ADD CONSTRAINT "FK_VerificationTokens_Users" 
      FOREIGN KEY ("UserId") REFERENCES "public"."Users"("Id") ON DELETE CASCADE;
      
      ALTER TABLE "public"."ApiKeys"
      ADD CONSTRAINT "FK_ApiKeys_Users" 
      FOREIGN KEY ("UserId") REFERENCES "public"."Users"("Id") ON DELETE CASCADE;
    `);
    
    // Create sequence for auto-increment if needed
    await queryRunner.query(`
      CREATE SEQUENCE IF NOT EXISTS "public"."Users_Id_seq";
      SELECT setval('"public"."Users_Id_seq"', (SELECT MAX("Id") FROM "public"."Users"), true);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // This is a complex migration to revert, but we can restore from backup if needed
    if (await queryRunner.query(`SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'Users_Backup')`)) {
      // Drop constraints first
      await queryRunner.query(`
        ALTER TABLE "public"."VerificationTokens" DROP CONSTRAINT IF EXISTS "FK_VerificationTokens_Users";
        ALTER TABLE "public"."ApiKeys" DROP CONSTRAINT IF EXISTS "FK_ApiKeys_Users";
      `);
      
      // Restore original table
      await queryRunner.query(`
        DROP TABLE "public"."Users";
        ALTER TABLE "public"."Users_Backup" RENAME TO "Users";
      `);
      
      // Update related tables back to string format
      await queryRunner.query(`
        ALTER TABLE "public"."VerificationTokens"
        ALTER COLUMN "UserId" TYPE VARCHAR(36);
        
        ALTER TABLE "public"."ApiKeys"
        ALTER COLUMN "UserId" TYPE VARCHAR(36);
      `);
      
      // Recreate foreign key constraints
      await queryRunner.query(`
        ALTER TABLE "public"."VerificationTokens"
        ADD CONSTRAINT "FK_VerificationTokens_Users" 
        FOREIGN KEY ("UserId") REFERENCES "public"."Users"("Id") ON DELETE CASCADE;
        
        ALTER TABLE "public"."ApiKeys"
        ADD CONSTRAINT "FK_ApiKeys_Users" 
        FOREIGN KEY ("UserId") REFERENCES "public"."Users"("Id") ON DELETE CASCADE;
      `);
      
      // Drop sequence
      await queryRunner.query(`DROP SEQUENCE IF EXISTS "public"."Users_Id_seq";`);
    }
  }
} 