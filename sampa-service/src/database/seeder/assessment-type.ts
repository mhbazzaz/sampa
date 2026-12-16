import { AssessmentType } from 'src/assessment/entities/assessment-type.entity';
import { DataSource } from 'typeorm';

export const assessmentTypes = [
  {
    id: '6343b59e-bacf-4499-b9c4-1b7eae2a41e2',
    name: 'ava',
    description: 'برنامه کاربردی',
  },
  {
    id: '139db555-41cb-4001-93ac-8f853699ab24',
    name: 'sca',
    description: 'سیستم و سرویس',
  },
  {
    id: '8822ffd9-6a5c-454e-b256-53c7094b366c',
    name: 'csa',
    description: 'احراز هویت رمزنگاری',
  },
  {
    id: 'c42a089b-cbf2-458a-b171-507d8ee189e5',
    name: 'soc',
    description: 'عملیات امنیت',
  },
  {
    id: 'e207dca3-8984-4454-a416-4a61fc52ee94',
    name: 'bcm',
    description: 'تداوم کسب و کار',
  },
];

export const AssessmentTypeSeeder = async (datasource: DataSource) =>
  datasource.transaction(async (manager) => {
    const repository = manager.getRepository(AssessmentType);
    const existing = await repository.find({ withDeleted: true });

    for (const seed of assessmentTypes) {
      // Older installations generated UUIDs. Preserve active IDs and their references.
      const active = existing.find(
        (row) => row.name === seed.name && !row.deletedAt,
      );
      if (active) {
        if (active.description !== seed.description) {
          await repository.update(active.id, { description: seed.description });
        }
        continue;
      }

      const byId = existing.find((row) => row.id === seed.id);
      if (!byId) {
        await repository.insert({ ...seed });
      } else if (byId.name === seed.name) {
        await repository.update(seed.id, {
          description: seed.description,
          deletedAt: null,
        });
      } else {
        throw new Error(
          `Cannot seed ${seed.name}: assessment type ID ${seed.id} belongs to ${byId.name}`,
        );
      }
    }

    return true;
  });
