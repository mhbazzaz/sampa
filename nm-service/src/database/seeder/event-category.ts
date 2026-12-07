import { EventCategory } from 'src/event-category/entities/event-category.entity';
import { DataSource } from 'typeorm';

const eventCategories: {
  id: string;
  name: string;
  nameFa: string;
  description: string;
}[] = [
  {
    id: '3fdedee4-3754-4738-b5d0-2778d9274b79',
    name: 'EMAIL',
    nameFa: 'ایمیل',
    description: 'ایمیل',
  },
  {
    id: '0a5b0c22-406d-4af1-98d2-71ec369c0f7c',
    name: 'SMS',
    nameFa: 'پیامک',
    description: 'پیامک',
  },
];

export const EventCategorySeeder = async (datasource: DataSource) => {
  for (let i = 0; i < eventCategories.length; i++) {
    const element = eventCategories[i];

    const record = await datasource.getRepository(EventCategory).findOne({
      where: {
        id: element.id,
        name: element.name,
      },
    });

    if (record) {
      continue;
    }

    await datasource.getRepository(EventCategory).save(element);
  }

  return true;
};
