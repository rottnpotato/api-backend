import { MigrationInterface, QueryRunner } from 'typeorm';

export class RenameRequestsToTokens1725105000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Rename the column from MaxRequests to MaxTokens
    await queryRunner.query(`
      ALTER TABLE "Subscriptions" 
      RENAME COLUMN "MaxRequests" TO "MaxTokens"
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Revert the change: Rename MaxTokens back to MaxRequests
    await queryRunner.query(`
      ALTER TABLE "Subscriptions" 
      RENAME COLUMN "MaxTokens" TO "MaxRequests"
    `);
  }
} 