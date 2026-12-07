import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { I18nService } from 'nestjs-i18n';
import * as sanitizeHtml from 'sanitize-html';
import { AssessmentLayerRepository } from 'src/assessment/repositories/assessment-layer.repository';
import { AssessmentRequestRepository } from 'src/assessment/repositories/assessment-request.repository';
import { PaginationDto } from 'src/common/pagination-dto/pagination.dto';
import { Role } from 'src/role/entities/role.entity';
import { FindOptionsWhere, ILike, In } from 'typeorm';
import { CreateTestcaseItemDto } from '../dto/input/create-test-case-item.dto';
import { FindTestcaseItemQueryDataMigrationDto } from '../dto/input/find-filtered-test-case-item-for-data-migration.dto';
import { FindFilteredTestcaseItemQueryDto } from '../dto/input/find-filtered-test-case-item.dto';
import { UpdateTestcaseItemDto } from '../dto/input/update-test-case-item.dto';
import { TestcaseItem } from '../entities/testcase-item.entity';
import { TestcaseItemRepository } from '../repositories/testcase-item.repository';

const sanitizeConfig = {
  allowedTags: sanitizeHtml.defaults.allowedTags.concat(['img']),
  allowedAttributes: {
    ...sanitizeHtml.defaults.allowedAttributes,
    img: ['src', 'alt', 'title', 'width', 'height'],
  },
  allowedSchemes: ['http', 'https', 'data'],
};

@Injectable()
export class TestcaseItemService {
  constructor(
    private readonly testcaseItemRepository: TestcaseItemRepository,
    private readonly assessmentRequestRepository: AssessmentRequestRepository,
    private readonly assessmentLayerRepository: AssessmentLayerRepository,
    private readonly i18nService: I18nService,
  ) {}

  //------------------------------
  async create(data: CreateTestcaseItemDto): Promise<TestcaseItem> {
    const cleanProvesDefault = sanitizeHtml(
      data.provesDefault || '',
      sanitizeConfig,
    );
    const cleanSuggestionDefault = sanitizeHtml(
      data.suggestionDefault || '',
      sanitizeConfig,
    );

    return await this.testcaseItemRepository.createTransactional({
      ...data,
      provesDefault: cleanProvesDefault,
      suggestionDefault: cleanSuggestionDefault,
    });
  }

  //------------------------------
  async findOne(id: string): Promise<TestcaseItem | null> {
    return await this.testcaseItemRepository.findOneWithEnabledRelations(id);
  }

  //------------------------------
  async findAll() {
    return await this.testcaseItemRepository.findAllWithEnabledRelations();
  }

  //------------------------------
  async update(
    data: FindOptionsWhere<TestcaseItem>,
    updatePayload: UpdateTestcaseItemDto,
  ): Promise<TestcaseItem | null> {
    if (updatePayload.provesDefault) {
      updatePayload.provesDefault = sanitizeHtml(
        updatePayload.provesDefault,
        sanitizeConfig,
      );
    }
    if (updatePayload.suggestionDefault) {
      updatePayload.suggestionDefault = sanitizeHtml(
        updatePayload.suggestionDefault,
        sanitizeConfig,
      );
    }

    return await this.testcaseItemRepository.updateTransactional(
      data,
      updatePayload,
    );
  }

  //------------------------------
  async getFilteredTestcaseItems(
    requestLayerId: string,
    query: PaginationDto,
    memberId: string,
    memberRoles: Role[],
  ) {
    // Keep the existing assessment-layer access boundary.
    const layer =
      await this.assessmentLayerRepository.getOneAssessmentLayerQueryBuilder(
        requestLayerId,
        memberRoles,
        memberId,
        false,
      );
    if (!layer?.assessmentRequest) throw new NotFoundException();

    return this.testcaseItemRepository.getFilteredTestcaseItems(
      {
        ...query,
        environmentId: layer.assessmentRequest.environmentId,
        assetTypeId: layer.assessmentRequest.asset?.assetTypeId,
        requestId: layer.assessmentRequestId,
      },
      { memberId, roles: memberRoles, submittedOnly: false },
    );
  }

  //------------------------------
  async getFilteredTestcaseItemsAdmin(query: FindFilteredTestcaseItemQueryDto) {
    const assessmentTypeId = query.assessmentTypeIds?.[0];

    if (!assessmentTypeId) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_REQUIRED_PROPERTY', {
          args: { property: 'assessmentTypeIds' },
        }),
      );
    }

    const layer = await this.assessmentLayerRepository.findOne({
      where: {
        assessmentRequestId: query.requestId,
        assessmentTypeId,
      },
    });

    if (!layer) {
      throw new NotFoundException(
        this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
          args: { property: 'layer' },
        }),
      );
    }

    return await this.testcaseItemRepository.getFilteredTestcaseItems(query);
  }

  //------------------------------
  async getFilteredForDataMigration(
    query: FindTestcaseItemQueryDataMigrationDto,
  ) {
    return await this.testcaseItemRepository.findOne({
      where: {
        legacyId: query.legacyId,
        nameFa: query.nameFa,
      },
    });
  }

  //------------------------------
  async getFilteredRequestUserScope(
    query: FindFilteredTestcaseItemQueryDto,
    memberRoles: Role[],
    memberId: string,
  ) {
    if (!query.requestId)
      throw new BadRequestException('requestId is required');
    const request = await this.assessmentRequestRepository.findOne({
      where: { id: query.requestId },
      relations: { asset: true },
    });
    if (!request) throw new NotFoundException();
    return this.testcaseItemRepository.getFilteredTestcaseItems(
      {
        ...query,
        environmentId: request.environmentId,
        assetTypeId: request.asset?.assetTypeId,
      },
      { memberId, roles: memberRoles, submittedOnly: true },
    );
  }

  //------------------------------
  async findAllPagination(query: FindFilteredTestcaseItemQueryDto) {
    const allowedSortFields: ('isEnabled' | 'createdAt')[] = [
      'isEnabled',
      'createdAt',
    ]; // Add your fields here
    const allowedDirections: ('ASC' | 'DESC')[] = ['ASC', 'DESC'];

    const sortField: 'isEnabled' | 'createdAt' =
      query.orderBy && allowedSortFields.includes(query.orderBy)
        ? query.orderBy
        : 'createdAt';
    const sortDirection: 'ASC' | 'DESC' =
      query.orderDirection && allowedDirections.includes(query.orderDirection)
        ? query.orderDirection
        : 'DESC';

    return await this.testcaseItemRepository.findAllPagination(
      query.skip,
      query.take,
      {
        where: {
          name: query.name ? ILike(`%${query.name}%`) : undefined,
          isEnabled:
            query.isEnabled !== undefined ? query.isEnabled : undefined,
          nameFa: query.nameFa ? ILike(`%${query.nameFa}%`) : undefined,
          ...(query.testcaseGroupId || query.assessmentTypeIds?.length
            ? {
                testcaseGroup: {
                  ...(query.testcaseGroupId
                    ? { id: query.testcaseGroupId }
                    : {}),
                  ...(query.assessmentTypeIds?.length
                    ? { assessmentType: { id: In(query.assessmentTypeIds) } }
                    : {}),
                },
              }
            : {}),
        },
        relations: {
          testcaseGroup: {
            assessmentType: true,
          },
          testcaseContents: true,
          assetTestCases: {
            assetType: true,
          },
          environments: true,
        },
        order: { [sortField]: sortDirection },
      },
    );
  }

  //------------------------------
  async remove(id: string) {
    const relations = [];
    const row = await this.testcaseItemRepository.findOne({
      where: { id },
      relations: { testcaseContents: true },
    });

    if (!row) {
      throw new NotFoundException();
    }

    if (row.testcaseContents && row.testcaseContents.length > 0) {
      relations.push(this.i18nService.t('objects.test case content'));
    }

    if (relations.length > 0) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_HAS_RELATION', {
          args: {
            property: relations.join(` ${this.i18nService.t('objects.and')} `),
          },
        }),
      );
    }

    return await this.testcaseItemRepository.findAndDelete({ id });
  }
}
