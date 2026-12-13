import { MigrationInterface, QueryRunner } from 'typeorm';

export class AllowDuplicateFileNames1797148800000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "file" ADD COLUMN IF NOT EXISTS "storagePath" varchar',
    );
    await queryRunner.query(
      'CREATE UNIQUE INDEX IF NOT EXISTS "file_active_path" ON "file" ("path") WHERE "deletedAt" IS NULL',
    );
    await queryRunner.query('DROP INDEX IF EXISTS "file_name_deletedAt"');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const stored = await queryRunner.query(
      'SELECT 1 FROM "file" WHERE "storagePath" IS NOT NULL LIMIT 1',
    );
    if (stored.length) {
      throw new Error(
        'Restore physical attachment paths before reverting shared file storage.',
      );
    }
    await queryRunner.query(
      'CREATE UNIQUE INDEX "file_name_deletedAt" ON "file" ("name") WHERE "deletedAt" IS NULL',
    );
    await queryRunner.query('DROP INDEX IF EXISTS "file_active_path"');
    await queryRunner.query('ALTER TABLE "file" DROP COLUMN "storagePath"');
  }
}
