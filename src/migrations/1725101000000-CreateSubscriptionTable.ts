import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateSubscriptionTable1725101000000
  implements MigrationInterface
{
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'Subscriptions',
        columns: [
          {
            name: 'Id',
            type: 'int',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
          {
            name: 'Name',
            type: 'varchar',
            length: '100',
            isNullable: false,
          },
          {
            name: 'Description',
            type: 'varchar',
            length: '500',
            isNullable: true,
          },
          {
            name: 'PlanType',
            type: 'varchar',
            length: '50',
            isNullable: false,
          },
          {
            name: 'MaxRequests',
            type: 'int',
            default: 0,
            isNullable: false,
          },
          {
            name: 'Price',
            type: 'decimal',
            precision: 10,
            scale: 2,
            default: 0,
            isNullable: false,
          },
          {
            name: 'Currency',
            type: 'varchar',
            length: '3',
            default: "'USD'",
            isNullable: false,
          },
          {
            name: 'BillingCycle',
            type: 'varchar',
            length: '20',
            default: "'monthly'",
            isNullable: false,
          },
          {
            name: 'IsActive',
            type: 'boolean',
            default: true,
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
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('Subscriptions');
  }
}
