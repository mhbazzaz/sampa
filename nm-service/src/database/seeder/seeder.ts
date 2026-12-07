import { connectionSource } from 'src/config/typeorm-connection-source';
import { EventCategorySeeder } from './event-category';
import { EventTypeSeeder } from './event-type';

const init = async () => {
  await connectionSource.initialize();
  await EventCategorySeeder(connectionSource);
  await EventTypeSeeder(connectionSource);
};

init();
