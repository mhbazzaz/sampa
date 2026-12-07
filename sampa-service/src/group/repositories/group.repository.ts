import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { I18nService } from 'nestjs-i18n';
import { AbstractRepository } from 'src/database/abstract.repository';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { CreateGroupInstanceDto } from '../dto/input';
import { Group } from '../entities/group.entity';

@Injectable()
export class GroupRepository extends AbstractRepository<Group> {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Group)
    private groupRepository: Repository<Group>,
    private i18nService: I18nService,
  ) {
    super(groupRepository, i18nService);
  }

  //------------------------------
  async createGroup(body: CreateGroupInstanceDto, manager?: EntityManager) {
    const { name, asset, bindingType, superiorId } = body;

    return this.save({ name, asset, bindingType, superiorId }, manager);
  }
}
