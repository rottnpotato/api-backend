import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddHasUsedFreeTrialToUsers1725109500000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "public"."Users" 
      ADD COLUMN IF NOT EXISTS "HasUsedFreeTrial" BOOLEAN NOT NULL DEFAULT false
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "public"."Users" 
      DROP COLUMN IF EXISTS "HasUsedFreeTrial"
    `);
  }
} 