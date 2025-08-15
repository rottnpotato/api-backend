import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddGoogleIdToUsers1725108000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "public"."Users"
      ADD COLUMN IF NOT EXISTS "GoogleId" character varying(255);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "public"."Users"
      DROP COLUMN IF EXISTS "GoogleId";
    `);
  }
} 