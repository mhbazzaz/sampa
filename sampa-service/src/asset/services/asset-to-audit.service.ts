import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import axios from 'axios';
import { I18nService } from 'nestjs-i18n';
import httpClient from 'src/common/helpers/http-client';

import {
  AssetCategoryInterface,
  AssetTypeInterface,
  IAssetVersion,
  IDeleteAssetEventPayload,
} from 'src/common/interfaces';
import { Group } from 'src/group/entities/group.entity';
import { Member } from 'src/member/entities/member.entity';
import { StatesService } from 'src/states/services/states.service';
import { Vault } from 'src/vault/vault';
import {
  EntityManager,
  FindOneOptions,
  FindOptionsWhere,
  In,
  Like,
} from 'typeorm';
import { CreateAssetDto, ValidateAssetDeletionDto } from '../dto/input';
import { AssetRetrievalArrayDto } from '../dto/input/asset-retrieval.dto';
import { FindAllAssetQueryDto } from '../dto/input/get-asset-filtered-query-params.dto';
import { FindAllAssetsGroupedByReferenceQueryDto } from '../dto/input/get-asset-filtered-query-params.dto copy';
import { GetAssetsGroupedVersionsDTO } from '../dto/input/get-assets-grouped-versions.dto';
import { AssetRepository } from '../repositories/asset-to-audit.repository';
import { GetAssetsGroupedDTO } from '../dto/input/get-assets-grouped.dto';
import { AssetToAudit } from '../entities/asset-to-audit.entity';
import { AssetType } from '../entities/asset-type.entity';
import { AssetTypeService } from './asset-type.service';
import { HttpService } from 'src/http/http.service';

@Injectable()
export class AssetService {
  constructor(
    private readonly assetRepository: AssetRepository,
    private readonly assetTypeService: AssetTypeService,
    private readonly statesService: StatesService,
    private readonly httpService: HttpService,
    private readonly i18nService: I18nService,
  ) {}

  //------------------------------
  async create(data: CreateAssetDto, manager: EntityManager) {
    const { title, assetTypeId, baseline, referenceId } = data;

    const assetVersion = await this.httpService.getAssetVersionByBaseline(
      baseline,
      referenceId,
    );

    if (!assetVersion) {
      throw new NotFoundException(
        this.i18nService.t('messages.ERROR_ASSET_NOT_FOUND'),
      );
    }

    const versionDetails = this.mapAssetData(assetVersion);

    const asset = new AssetToAudit({
      title,
      baseline,
      referenceId,
      assetTypeId,
      ...versionDetails,
    });

    return this.assetRepository.save(asset, manager);
  }

  //------------------------------
  async findOne(
    data: FindOneOptions<AssetToAudit>,
  ): Promise<AssetToAudit | null> {
    return this.assetRepository.findOne(data);
  }

  //------------------------------
  async findAll() {
    return this.assetRepository.findAll();
  }

  //------------------------------
  async update(
    data: FindOptionsWhere<AssetToAudit>,
    updateAsset: Partial<AssetToAudit>,
  ) {
    return this.assetRepository.update(data, updateAsset);
  }

  //------------------------------
  async remove(data: FindOptionsWhere<AssetToAudit>) {
    return this.assetRepository.findAndDelete(data);
  }

  //------------------------------
  async getAssetsGrouped(query: GetAssetsGroupedDTO, member: Member) {
    return this.assetRepository.getAssetsGrouped(query, member);
  }

  //------------------------------
  async getAssetsGroupedVersions(
    query: GetAssetsGroupedVersionsDTO,
    member: Member,
  ) {
    return this.assetRepository.getAssetsGroupedVersions(query, member);
  }

  //------------------------------
  async findAllPagination(query: FindAllAssetQueryDto) {
    return this.assetRepository.findAllPagination(query.skip, query.take, {
      where: {
        referenceId: query.referenceId ? query.referenceId : undefined,
        title: query.title ? Like(`%${query.title}%`) : undefined,
      },
      order: { createdAt: 'DESC' },
    });
  }

  //------------------------------
  async findAllAssetsGroupedByReferenceUserScope(
    query: FindAllAssetsGroupedByReferenceQueryDto,
  ) {
    return this.assetRepository.findAllAssetsGroupedByReferenceUserScope(query);
  }

  //------------------------------
  async getAssetInfo(id: string) {
    const foundAsset = await this.assetRepository.findOne({
      where: { id },
      relations: [
        'group',
        'group.groupMembership',
        'group.groupMembership.user',
        'accountable',
        'responsible',
      ],
      select: {
        accountable: { id: true, firstName: true, lastName: true },
        responsible: { id: true, firstName: true, lastName: true },
      },
    });

    if (!foundAsset) {
      throw new NotFoundException(
        this.i18nService.t('messages.ERROR_ASSET_NOT_FOUND'),
      );
    }

    const leadInfo = (foundAsset.group || [])
      .filter((group) => group.groupMembership)
      .map((group) =>
        (group.groupMembership || [])
          .filter((membership) => membership.isLead && membership.user)
          .map((membership) => ({
            id: membership.userId,
            firstName: membership.user?.firstName,
            lastName: membership.user?.lastName,
          })),
      )
      .reduce((acc, leads) => acc.concat(leads), []);

    return {
      assetId: foundAsset.id,
      assetTitle: foundAsset.title,
      assetEnvironmentTitle: foundAsset.title,
      baseline: foundAsset.baseline,
      accountableId: foundAsset.accountableId,
      accountable: this.generateFullname(foundAsset.accountable),
      accountableDeputyId: foundAsset.accountableDeputyId,
      accountableDeputyName: foundAsset.accountableDeputyName,
      accountableManagementId: foundAsset.accountableManagementId,
      accountableManagementName: foundAsset.accountableManagementName,
      accountableGroupId: foundAsset.accountableGroupId,
      accountableGroupName: foundAsset.accountableGroupName,
      responsibleId: foundAsset.responsibleId,
      responsible: this.generateFullname(foundAsset.responsible),
      responsibleDeputyId: foundAsset.responsibleDeputyId,
      responsibleDeputyName: foundAsset.responsibleDeputyName,
      responsibleManagementId: foundAsset.responsibleManagementId,
      responsibleManagementName: foundAsset.responsibleManagementName,
      responsibleGroupId: foundAsset.responsibleGroupId,
      responsibleGroupName: foundAsset.responsibleGroupName,
      applicantManager: leadInfo,
    };
  }

  //------------------------------
  async assetRetrieval(
    data: AssetRetrievalArrayDto,
    cookie: string | undefined,
  ) {
    const { dataList } = data;

    const createdAssets: AssetToAudit[] = [];
    const createdAssetTypes: AssetType[] = [];
    const inputAssetTypeIds = new Set<string>();

    const ASSET_MANAGEMENT_SERVICE_URL = await Vault.instance.get(
      'ASSET_MANAGEMENT_SERVICE_URL',
      'sampa-service',
    );

    for (const data of dataList) {
      const { assetTypeIds = [] } = data;

      for (const assetTypeId of assetTypeIds) {
        try {
          inputAssetTypeIds.add(assetTypeId);

          const { data } = await httpClient.get(
            `${ASSET_MANAGEMENT_SERVICE_URL}/asset-management/api/v1/admin/asset-type/${assetTypeId}`,
            {
              headers: {
                Cookie: cookie,
              },
            },
          );

          if (data?.data) {
            const assetCategory: Partial<AssetCategoryInterface> = {
              name: data.data.assetCategory.name,
              id: data.data.assetCategory.id,
            };

            const assetType: Partial<AssetTypeInterface> = {
              name: data.data.name,
              code: data.data.code,
              assetCategoryId: data.data.assetCategoryId,
              id: assetTypeId,
            };

            const processedType =
              await this.assetTypeService.processGroupedAssetType(
                assetType,
                assetCategory,
              );
            createdAssetTypes.push(processedType);
          }
        } catch (error) {
          if (axios.isAxiosError(error)) {
            if (error.response) {
              throw new BadRequestException(error.response.data.message);
            }
            throw error;
          }
        }
      }
    }

    const existingAssetTypes = await this.assetTypeService.getAllAssetTypes();

    const indices = this.getMissingIndices(
      existingAssetTypes,
      Array.from(inputAssetTypeIds).map((id) => ({ id })),
    );

    for (const index of indices) {
      await this.assetTypeService.update(
        { id: existingAssetTypes[index].id },
        { isArchived: true },
      );
    }

    return { createdAssets, createdAssetTypes };
  }

  //------------------------------
  async validateAssetDeletion(body: ValidateAssetDeletionDto) {
    const { referenceId, baselines } = body;

    const assets = await this.assetRepository.findAll({
      where: { referenceId, baseline: In(baselines) },
      relations: { assessmentRequests: true },
      select: { id: true, assessmentRequests: { stateId: true } },
    });

    if (!assets.length) {
      return true;
    }

    const closedState = await this.statesService.findClosedRequestState();

    const hasOpenRequests = assets.some(({ assessmentRequests }) =>
      assessmentRequests.some(({ stateId }) => stateId !== closedState!.id),
    );

    return !hasOpenRequests;
  }

  async archiveDeletedAssetGroups(
    payload: IDeleteAssetEventPayload,
    manager: EntityManager,
  ) {
    const { referenceId, baselines } = payload;
    const assetRepository = manager.getRepository(AssetToAudit);

    const assets = await assetRepository.find({
      where: { referenceId, baseline: In(baselines) },
      select: ['id'],
    });

    const assetIds = assets.map((asset) => asset.id);

    await manager.getRepository(Group).update(
      {
        assetId: In(assetIds),
        archived: false,
      },
      { archived: true },
    );
  }

  //------------------------------
  getMissingIndices(
    existingAssetTypes: { id: string }[],
    inputAssetTypeIds: { id: string }[],
  ): number[] {
    const inputIdsSet = new Set(inputAssetTypeIds.map((item) => item.id));

    return existingAssetTypes
      .map((item, index) => (inputIdsSet.has(item.id) ? -1 : index))
      .filter((index) => index !== -1);
  }

  //------------------------------
  private mapAssetData(payload: Partial<IAssetVersion>): Partial<AssetToAudit> {
    return {
      accountableId: payload.accountableId,
      accountableDeputyId: payload.accountableDeputyId,
      accountableDeputyName: payload.accountableDeputyName,
      accountableManagementId: payload.accountableManagementId,
      accountableManagementName: payload.accountableManagementName,
      accountableGroupId: payload.accountableGroupId,
      accountableGroupName: payload.accountableGroupName,
      responsibleId: payload.editorId,
      responsibleDeputyId: payload.editorDeputyId,
      responsibleDeputyName: payload.editorDeputyName,
      responsibleManagementId: payload.editorManagementId,
      responsibleManagementName: payload.editorManagementName,
      responsibleGroupId: payload.editorGroupId,
      responsibleGroupName: payload.editorGroupName,
    };
  }

  //------------------------------
  private generateFullname(member: Member) {
    return `${member?.firstName} ${member?.lastName}`;
  }
}
