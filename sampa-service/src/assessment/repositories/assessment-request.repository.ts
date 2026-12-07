import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as dayjs from 'dayjs';
import { I18nService } from 'nestjs-i18n';
import { Action } from 'src/action/entities/action.entity';
import { AssetToAudit } from 'src/asset/entities/asset-to-audit.entity';
import { ActionEnum } from 'src/common/enums/action.enum';
import { CategoryEnum } from 'src/common/enums/category.enum';
import { ProcessEnum } from 'src/common/enums/process.enum';
import { GetCartableDto } from 'src/common/pagination-dto/get-cartable.dto';
import { AbstractRepository } from 'src/database/abstract.repository';
import { GroupMembershipRepository } from 'src/group-membership/repositories/group-membership.repository';
import { Member } from 'src/member/entities/member.entity';
import { Role } from 'src/role/entities/role.entity';
import { StateTransitionRepository } from 'src/state-transition/repositories/state-transition.repository';
import { State } from 'src/states/entities/state.entity';
import { DataSource, DeepPartial, In, QueryRunner, Repository } from 'typeorm';
import { AssessmentReportFilterDto } from '../dto/input/assessment-report-filter.dto';
import { FindAllAssessmentQueryDto } from '../dto/input/find-all-assessment-request-query.dto';
import { AssessmentLayer } from '../entities/assessment-layer.entity';
import { AssessmentRequest } from '../entities/assessment-request.entity';
import { AssessmentTeamRepository } from './assessment-team.repository';

@Injectable()
export class AssessmentRequestRepository extends AbstractRepository<AssessmentRequest> {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(AssessmentRequest)
    private assessmentRequestRepository: Repository<AssessmentRequest>,
    private assessmentTeamRepository: AssessmentTeamRepository,
    private groupMembershipRepository: GroupMembershipRepository,
    private stateTransitionRepository: StateTransitionRepository,
    private i18nService: I18nService,
  ) {
    super(assessmentRequestRepository, i18nService);
  }

  //------------------------------
  async createAssessmentRequest(data: {
    environmentId: string;
    asset: AssetToAudit;
    stateId: string;
    applicantId: string;
    assetToAuditBaseline: string;
    applicantManagerId: string;
    groupId: string;
    cisoId: string;
    info: string;
    code: string | undefined;
    legacyId?: string;
  }) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const now = dayjs();
      const startOfYear = dayjs(now.year() + '-01-01');
      const dayOfYear = now.diff(startOfYear, 'day') + 1;
      const dayOfYearStr = dayOfYear.toString().padStart(3, '0');
      const yearShort = now.format('YY');

      const baseNumber = `${data.code}-${yearShort}${dayOfYearStr}`;

      const latestRequest = await queryRunner.manager
        .getRepository(AssessmentRequest)
        .createQueryBuilder('assessmentRequest')
        .setLock('pessimistic_write')
        .where('assessmentRequest.requestNumber LIKE :pattern', {
          pattern: `${baseNumber}-%`,
        })
        .orderBy('assessmentRequest.requestNumber', 'DESC')
        .getOne();

      let sequenceNumber = '01';
      if (latestRequest) {
        const lastSequence = latestRequest.requestNumber.split('-')[2];
        const nextNumber = parseInt(lastSequence, 10) + 1;
        if (nextNumber > 99) {
          throw new InternalServerErrorException(
            'Error during creating request number: sequence overflow',
          );
        }
        sequenceNumber = nextNumber.toString().padStart(2, '0');
      }

      const requestNumber = `${baseNumber}-${sequenceNumber}`;

      const assessmentRequest = queryRunner.manager.create(AssessmentRequest, {
        environmentId: data.environmentId,
        asset: data.asset,
        stateId: data.stateId,
        applicantId: data.applicantId,
        applicantManagerId: data.applicantManagerId,
        cisoId: data.cisoId,
        assetToAuditBaseline: data.assetToAuditBaseline,
        info: data.info,
        legacyId: data.legacyId,
        groupId: data.groupId,
        requestNumber,
      });

      const savedAssessmentRequest = await queryRunner.manager.save(
        AssessmentRequest,
        assessmentRequest,
      );

      await queryRunner.commitTransaction();
      return savedAssessmentRequest;
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  //------------------------------
  async createAssessmentRequestForDataMigration(data: {
    environmentId: string;
    asset: AssetToAudit;
    stateId: string;
    applicantId: string;
    assetToAuditBaseline: string;
    applicantManagerId: string;
    groupId: string;
    cisoId: string;
    info: string;
    requestNumber: string;
    code: string | undefined;
    legacyId?: string;
    createdAt?: Date;
  }) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const requestNumber = data.requestNumber;
      const assessmentRequest = queryRunner.manager.create(AssessmentRequest, {
        environmentId: data.environmentId,
        asset: data.asset,
        stateId: data.stateId,
        applicantId: data.applicantId,
        applicantManagerId: data.applicantManagerId,
        cisoId: data.cisoId,
        assetToAuditBaseline: data.assetToAuditBaseline,
        info: data.info,
        legacyId: data.legacyId,
        groupId: data.groupId,
        requestNumber,
        createdAt: data.createdAt,
      });

      const savedAssessmentRequest = await queryRunner.manager.save(
        AssessmentRequest,
        assessmentRequest,
      );

      await queryRunner.commitTransaction();
      return savedAssessmentRequest;
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  //------------------------------
  async createAssessmentLayer(data: {
    stateId: string;
    assessmentRequest: AssessmentRequest;
    assessmentTypeId: string;
  }) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const newLayer = queryRunner.manager.create(AssessmentLayer, {
        stateId: data.stateId,
        assessmentRequestId: data.assessmentRequest.id,
        assessmentTypeId: data.assessmentTypeId,
      });

      const savedLayer = await queryRunner.manager.save(
        AssessmentLayer,
        newLayer,
      );

      await queryRunner.commitTransaction();
      return savedLayer;
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  //------------------------------
  async createAssessmentLayerForDataMigration(data: {
    stateId: string;
    assessmentRequest: AssessmentRequest;
    assessmentTypeId: string;
    criticalVulnerabilitiesCount?: number;
    highVulnerabilitiesCount?: number;
    mediumVulnerabilitiesCount?: number;
    lowVulnerabilitiesCount?: number;
    iterationCount?: number;
    createdAt?: Date;
  }) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const newLayer = queryRunner.manager.create(AssessmentLayer, {
        stateId: data.stateId,
        assessmentRequestId: data.assessmentRequest.id,
        assessmentTypeId: data.assessmentTypeId,
        criticalVulnerabilitiesCount: data.criticalVulnerabilitiesCount ?? 0,
        highVulnerabilitiesCount: data.highVulnerabilitiesCount ?? 0,
        mediumVulnerabilitiesCount: data.mediumVulnerabilitiesCount ?? 0,
        lowVulnerabilitiesCount: data.lowVulnerabilitiesCount ?? 0,
        iterationCount: data.iterationCount ?? 0,
        createdAt: data.createdAt,
      });

      const savedLayer = await queryRunner.manager.save(
        AssessmentLayer,
        newLayer,
      );

      await queryRunner.commitTransaction();
      return savedLayer;
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  //------------------------------
  async getAssessmentRequestById(id: string) {
    return this.findOne({
      where: { id },
      relations: [
        'environment',
        'assessmentLayers',
        'assessmentLayers.assessmentType',
        'asset',
      ],
    });
  }

  //------------------------------
  async updateTransactionable(
    id: string,
    entity: DeepPartial<AssessmentRequest>,
    queryRunner: QueryRunner,
  ) {
    return queryRunner.manager.update(AssessmentRequest, id, entity);
  }

  //------------------------------
  async getLastRequest(baseNumber: string): Promise<AssessmentRequest | null> {
    return await this.assessmentRequestRepository
      .createQueryBuilder('assessmentRequest')
      .where('assessmentRequest.requestNumber LIKE :pattern', {
        pattern: `${baseNumber}-%`,
      })
      .orderBy('assessmentRequest.requestNumber', 'DESC')
      .setLock('pessimistic_write')
      .getOne();
  }

  //------------------------------
  async getRequestCartable(
    actions: Action[],
    member: Member,
    memberRoles: Role[],
    query: GetCartableDto,
    sortField: string,
    sortDirection: 'ASC' | 'DESC',
  ): Promise<[AssessmentRequest[], number]> {
    const { requestLastUpdatedAt, requestLastId: lastId } = query;
    const actionIds = actions.map((action) => action.id);

    const stateTransitions = await this.stateTransitionRepository.findAll({
      where: { actionId: In(actionIds) },
      relations: {
        process: true,
        action: true,
        currentState: true,
        nextState: true,
      },
    });

    const stateTransitionIds = stateTransitions.map(
      (stateMachine) => stateMachine.currentStateId,
    );

    const qb = this.assessmentRequestRepository
      .createQueryBuilder('request')
      .leftJoinAndSelect('request.state', 'state')
      .leftJoinAndSelect('request.environment', 'environment')
      .leftJoinAndSelect('request.asset', 'asset')
      .leftJoinAndSelect('request.group', 'group')
      .leftJoinAndSelect('group.groupMembership', 'groupMembership')
      .leftJoinAndSelect('request.assessmentLayers', 'assessmentLayers')
      .leftJoinAndSelect('assessmentLayers.state', 'assessmentLayersState')
      .leftJoinAndSelect('assessmentLayers.assessmentType', 'assessmentType');

    if (stateTransitionIds.length > 0) {
      qb.where('request.stateId IN (:...stateTransitionIds)', {
        stateTransitionIds,
      });
    } else {
      return [[], 0];
    }

    if (query.title) {
      qb.andWhere('asset.title ILIKE :title', {
        title: `%${query.title}%`,
      });
    }

    if (query.baseline) {
      qb.andWhere(
        'COALESCE(request.assetToAuditBaseline, asset.baseline) ILIKE :baseline',
        { baseline: `%${query.baseline}%` },
      );
    }

    if (query.requestNumber) {
      qb.andWhere('request."requestNumber" ILIKE :requestNumber', {
        requestNumber: `%${query.requestNumber}%`,
      });
    }

    if (query.environment) {
      qb.andWhere('environment.name ILIKE :environment', {
        environment: `%${query.environment}%`,
      });
    }

    if (query.state) {
      qb.andWhere('state.nameFa ILIKE :state', {
        state: `%${query.state}%`,
      });
    }

    const hasReadAccess = actions.some(
      (action) =>
        action.name === ActionEnum.Read &&
        action.process?.name === ProcessEnum.AssessmentRequest,
    );

    if (!hasReadAccess) {
      const isApplicantManager = memberRoles.some(
        (role) => role.name === 'applicant manager',
      );

      if (isApplicantManager) {
        const teams = await this.groupMembershipRepository.getUserTeamMembers(
          member.id,
        );

        if (teams.length > 0) {
          qb.andWhere(
            '(request.applicantManagerId = :memberId OR request.applicantId IN (:...teams))',
            { memberId: member.id, teams },
          );
        } else {
          qb.andWhere('request.applicantManagerId = :memberId', {
            memberId: member.id,
          });
        }
      } else {
        qb.andWhere('groupMembership.userId = :memberId', {
          memberId: member.id,
        });
      }
    }

    const requestsCount = await qb.getCount();

    if (requestLastUpdatedAt && lastId) {
      qb.andWhere(
        `(request.${sortField} < :updatedAt OR (request.${sortField} = :updatedAt AND request.id < :lastId))`,
        {
          updatedAt: new Date(requestLastUpdatedAt),
          lastId: lastId,
        },
      );
    }

    const requests = await qb
      .orderBy(`request.${sortField}`, sortDirection)
      .addOrderBy('request.id', sortDirection) // Maintain secondary sort for consistent pagination
      .take(20)
      .getMany();

    return [requests, requestsCount];
  }

  //------------------------------
  async getRequestIfUserHasAccessToChangeIt(
    requestId: string,
    member: Member,
    memberRoles: Role[],
    relations: string[] = [],
  ) {
    const query = this.assessmentRequestRepository
      .createQueryBuilder('request')
      .where('request.id = :requestId', { requestId });

    const joined = new Set<string>();

    for (const relation of relations) {
      const parts = relation.split('.');
      let parentAlias = 'request';
      let currentPath = '';

      for (const part of parts) {
        currentPath = currentPath ? `${currentPath}.${part}` : part;

        if (!joined.has(currentPath)) {
          const alias = currentPath.replace(/\./g, '_');
          query.leftJoinAndSelect(`${parentAlias}.${part}`, alias);
          joined.add(currentPath);
        }

        parentAlias = currentPath.replace(/\./g, '_');
      }
    }

    const teams = await this.groupMembershipRepository.getUserTeamMembers(
      member.id,
    );

    const isApplicantManager = memberRoles.some(
      (role) => role.name === 'applicant manager',
    );

    if (isApplicantManager) {
      if (teams.length > 0) {
        query.andWhere(
          '(request.applicantManagerId = :memberId OR request.applicantId IN (:...teams))',
          { memberId: member.id, teams },
        );
      } else {
        query.andWhere('request.applicantManagerId = :memberId', {
          memberId: member.id,
        });
      }
    } else {
      if (teams.length > 0) {
        query.andWhere('request.applicantId IN (:...teams)', { teams });
      } else {
        return null;
      }
    }

    return query.getOne();
  }

  //------------------------------
  async getRequestWhetherUserCanReadItOrItIsUsers(
    requestId: string,
    member: Member,
    memberRoles: Role[],
    actions: Action[],
    relations: string[] = [],
  ) {
    const query = this.assessmentRequestRepository
      .createQueryBuilder('request')
      .where('request.id = :requestId', { requestId });

    const joined = new Set<string>();

    for (const relation of relations) {
      const parts = relation.split('.');
      let parentAlias = 'request';
      let currentPath = '';

      for (const part of parts) {
        currentPath = currentPath ? `${currentPath}.${part}` : part;

        if (!joined.has(currentPath)) {
          const alias = currentPath.replace(/\./g, '_');

          query.leftJoinAndSelect(`${parentAlias}.${part}`, alias);
          joined.add(currentPath);
        }

        parentAlias = currentPath.replace(/\./g, '_');
      }
    }

    const hasReadAccess =
      actions.findIndex((action) => {
        return (
          action.name === ActionEnum.Read &&
          action.process?.name === ProcessEnum.AssessmentRequest
        );
      }) !== -1;

    const isInternal = memberRoles.some(
      (role) => role.category === CategoryEnum.INTERNAL,
    );
    if (!hasReadAccess) {
      if (isInternal) {
        const isSupervisor = memberRoles.some((role) =>
          role.name.includes('supervisor'),
        );
        const isSAM = memberRoles.some((role) => role.name.includes('SAM'));

        if (isSAM) {
          query.andWhere(
            '(assessmentLayers_assessmentTeams.memberId = :memberId AND assessmentLayers_assessmentTeams.isSAM = true)',
            { memberId: member.id },
          );
        } else if (isSupervisor) {
          query.andWhere(
            '(assessmentLayers_assessmentTeams.memberId = :memberId AND assessmentLayers_assessmentTeams.isLead = true)',
            { memberId: member.id },
          );
        } else {
          query.andWhere(
            '(assessmentLayers_assessmentTeams.memberId = :memberId AND assessmentLayers_assessmentTeams.isLead = false)',
            { memberId: member.id },
          );
        }
      } else {
        const teams = await this.groupMembershipRepository.getUserTeamMembers(
          member.id,
        );

        const isApplicantManager = memberRoles.some(
          (role) => role.name === 'applicant manager',
        );
        if (isApplicantManager) {
          if (teams.length > 0) {
            query.andWhere(
              '(request.applicantManagerId = :memberId OR request.applicantId IN (:...teams))',
              { memberId: member.id, teams },
            );
          } else {
            query.andWhere('request.applicantManagerId = :memberId', {
              memberId: member.id,
            });
          }
        } else {
          if (teams.length > 0) {
            query.andWhere('request.applicantId IN (:...teams)', { teams });
          } else {
            return null;
          }
        }
      }
    }

    const data = await query.getOne();

    if (hasReadAccess || !isInternal || !data?.assessmentLayers) {
      return data;
    }

    const teams = await this.assessmentTeamRepository.findAll({
      where: {
        assessmentLayerId: In(
          data.assessmentLayers.map((assessmentLayer) => assessmentLayer.id),
        ),
      },
      relations: { member: true },
    });

    for (let i = 0; i < data!.assessmentLayers.length; i++) {
      const element = data!.assessmentLayers[i];
      element.assessmentTeams = [];
    }

    for (let i = 0; i < data!.assessmentLayers.length; i++) {
      const element = data!.assessmentLayers[i];

      const assessmentTeams = teams.filter(
        (team) => team.assessmentLayerId === element.id,
      );
      element.assessmentTeams = assessmentTeams;
    }
    return data;
  }

  //------------------------------
  async getAssessmentReports(filters: AssessmentReportFilterDto) {
    let finalRequestStateId: string | undefined;

    if (filters.isRequestFinalized !== undefined) {
      const stateRepository =
        this.assessmentRequestRepository.manager.getRepository(State);

      const finalRequestState = await stateRepository
        .createQueryBuilder('state')
        .innerJoin('state.process', 'process')
        .where('process.name = :processName', {
          processName: ProcessEnum.AssessmentRequest,
        })
        .orderBy('state.order', 'DESC')
        .getOne();

      finalRequestStateId = finalRequestState?.id;
    }

    const layerStateRepository =
      this.assessmentRequestRepository.manager.getRepository(State);

    const allLayerProcessStates = await layerStateRepository
      .createQueryBuilder('state')
      .innerJoin('state.process', 'process')
      .where('process.name = :processName', {
        processName: ProcessEnum.AssessmentLayer,
      })
      .orderBy('state.order', 'DESC')
      .getMany();

    const finalLayerStateId = allLayerProcessStates[0]?.id;

    const requestSubQuery = this.assessmentRequestRepository
      .createQueryBuilder('request')
      .select('request.id')
      .leftJoin('request.assessmentLayers', 'layer')
      .leftJoin('layer.state', 'layerState')
      .leftJoin('request.asset', 'asset')
      .leftJoin('request.state', 'state');

    let hasRequestFilters = false;

    if (filters.startTimeFrom) {
      requestSubQuery.andWhere('request.createdAt >= :startTimeFrom', {
        startTimeFrom: new Date(filters.startTimeFrom),
      });
      hasRequestFilters = true;
    }

    if (filters.startTimeTo) {
      requestSubQuery.andWhere('request.createdAt <= :startTimeTo', {
        startTimeTo: new Date(filters.startTimeTo),
      });
      hasRequestFilters = true;
    }

    if (filters.lastActTimeFrom) {
      requestSubQuery.andWhere('request.updatedAt >= :lastActTimeFrom', {
        lastActTimeFrom: new Date(filters.lastActTimeFrom),
      });
      hasRequestFilters = true;
    }

    if (filters.lastActTimeTo) {
      requestSubQuery.andWhere('request.updatedAt <= :lastActTimeTo', {
        lastActTimeTo: new Date(filters.lastActTimeTo),
      });
      hasRequestFilters = true;
    }

    if (filters.requestStateIds?.length) {
      requestSubQuery.andWhere('request.stateId IN (:...requestStateIds)', {
        requestStateIds: filters.requestStateIds,
      });
      hasRequestFilters = true;
    }

    if (filters.requestSide) {
      requestSubQuery.andWhere('state.side = :requestSide', {
        requestSide: filters.requestSide,
      });

      hasRequestFilters = true;
    }

    if (filters.layerSide) {
      requestSubQuery.andWhere('layerState.side = :layerSide', {
        layerSide: filters.layerSide,
      });

      hasRequestFilters = true;
    }

    if (filters.isRequestFinalized !== undefined && finalRequestStateId) {
      requestSubQuery.andWhere(
        filters.isRequestFinalized
          ? 'request.stateId = :finalRequestStateId'
          : 'request.stateId != :finalRequestStateId',
        { finalRequestStateId },
      );

      hasRequestFilters = true;
    }

    if (filters.layerStateIds?.length) {
      requestSubQuery.andWhere('layer.stateId IN (:...layerStateIds)', {
        layerStateIds: filters.layerStateIds,
      });
      hasRequestFilters = true;
    }

    if (filters.assessmentTypeIds?.length) {
      requestSubQuery.andWhere(
        'layer.assessmentTypeId IN (:...assessmentTypeIds)',
        {
          assessmentTypeIds: filters.assessmentTypeIds,
        },
      );
      hasRequestFilters = true;
    }

    if (filters.applicantIds?.length) {
      requestSubQuery.andWhere('request.applicantId IN (:...applicantIds)', {
        applicantIds: filters.applicantIds,
      });
      hasRequestFilters = true;
    }

    const vulnerabilityConditions: string[] = [];
    const vulnerabilityParams: Record<string, any> = {};

    if (
      filters.hasCriticalVulnerabilities !== undefined &&
      filters.hasCriticalVulnerabilities !== null
    ) {
      vulnerabilityConditions.push(
        'layer.criticalVulnerabilitiesCount >= :criticalThreshold',
      );
      vulnerabilityParams.criticalThreshold =
        filters.hasCriticalVulnerabilities;
    }

    if (
      filters.hasHighVulnerabilities !== undefined &&
      filters.hasHighVulnerabilities !== null
    ) {
      vulnerabilityConditions.push(
        'layer.highVulnerabilitiesCount >= :highThreshold',
      );
      vulnerabilityParams.highThreshold = filters.hasHighVulnerabilities;
    }

    if (
      filters.hasMediumVulnerabilities !== undefined &&
      filters.hasMediumVulnerabilities !== null
    ) {
      vulnerabilityConditions.push(
        'layer.mediumVulnerabilitiesCount >= :mediumThreshold',
      );
      vulnerabilityParams.mediumThreshold = filters.hasMediumVulnerabilities;
    }

    if (
      filters.hasLowVulnerabilities !== undefined &&
      filters.hasLowVulnerabilities !== null
    ) {
      vulnerabilityConditions.push(
        'layer.lowVulnerabilitiesCount >= :lowThreshold',
      );
      vulnerabilityParams.lowThreshold = filters.hasLowVulnerabilities;
    }

    if (vulnerabilityConditions.length > 0) {
      requestSubQuery.andWhere(
        `(${vulnerabilityConditions.join(' OR ')})`,
        vulnerabilityParams,
      );
      hasRequestFilters = true;
    }

    const filteredRequests = hasRequestFilters
      ? await requestSubQuery.getRawMany()
      : [];

    const filteredRequestIds = filteredRequests.map(
      (req: any) => req.request_id,
    );

    const assetRepository =
      this.assessmentRequestRepository.manager.getRepository('AssetToAudit');

    const assetQuery = assetRepository
      .createQueryBuilder('asset')
      .leftJoinAndSelect('asset.assetType', 'assetType')
      .leftJoinAndSelect('asset.group', 'assetGroup')
      .leftJoinAndSelect('assetGroup.groupMembership', 'assetGroupMembership')
      .leftJoinAndSelect('assetGroupMembership.user', 'assetGroupMember')
      .leftJoinAndSelect('asset.assessmentRequests', 'request')
      .leftJoinAndSelect('request.state', 'requestState')
      .leftJoinAndSelect('request.applicant', 'applicant')
      .leftJoinAndSelect('request.environment', 'environment')
      .leftJoinAndSelect('request.assessmentLayers', 'layer')
      .leftJoinAndSelect('layer.assessmentType', 'assessmentType')
      .leftJoinAndSelect('layer.state', 'layerState')
      .leftJoinAndSelect('layer.assessmentTeams', 'assessmentTeam')
      .leftJoinAndSelect('assessmentTeam.member', 'teamMember')
      .leftJoinAndSelect('asset.accountable', 'accountable')
      .leftJoinAndSelect('asset.responsible', 'responsible');

    if (filters.assetReferenceId) {
      assetQuery.andWhere('asset.referenceId = :assetReferenceId', {
        assetReferenceId: filters.assetReferenceId,
      });
    }

    if (filters.assetTitle) {
      assetQuery.andWhere('LOWER(asset.title) LIKE LOWER(:assetTitle)', {
        assetTitle: `%${filters.assetTitle}%`,
      });
    }

    if (filters.assetTypeId) {
      assetQuery.andWhere('asset.assetTypeId = :assetTypeId', {
        assetTypeId: filters.assetTypeId,
      });
    }

    if (hasRequestFilters && filteredRequestIds.length > 0) {
      assetQuery.andWhere('request.id IN (:...filteredRequestIds)', {
        filteredRequestIds,
      });
    } else if (hasRequestFilters && filteredRequestIds.length === 0) {
      return {
        data: [],
        total: 0,
      };
    }

    assetQuery
      .orderBy('asset.createdAt', 'DESC')
      .skip(filters.skip)
      .take(filters.take);

    const [data, total] = await assetQuery.getManyAndCount();

    const transformedData = data.map((asset: any) => {
      const requests = asset.assessmentRequests || [];

      const assetGroupMemberships: any[] = [];
      for (const grp of asset.assetGroup || []) {
        for (const gm of grp.groupMembership || []) {
          assetGroupMemberships.push(gm);
        }
      }

      const accountableMembers = assetGroupMemberships
        .filter((gm: any) => gm.isLead && gm.user)
        .map((gm: any) => ({
          id: gm.user.id,
          firstName: gm.user.firstName,
          lastName: gm.user.lastName,
          username: gm.user.username,
        }));

      const responsibleMembers = assetGroupMemberships
        .filter((gm: any) => gm.isMember && gm.user)
        .map((gm: any) => ({
          id: gm.user.id,
          firstName: gm.user.firstName,
          lastName: gm.user.lastName,
          username: gm.user.username,
        }));

      const filteredAssetRequests =
        hasRequestFilters && filteredRequestIds.length > 0
          ? requests.filter((req: any) => filteredRequestIds.includes(req.id))
          : requests;

      const requestsWithTotals = filteredAssetRequests.map((request: any) => {
        const layers = request.assessmentLayers || [];

        let filteredLayers = layers;

        if (filters.assessmentTypeIds?.length) {
          filteredLayers = filteredLayers.filter((layer: any) =>
            filters.assessmentTypeIds?.includes(layer.assessmentTypeId),
          );
        }

        if (filters.layerStateIds?.length) {
          filteredLayers = filteredLayers.filter((layer: any) =>
            filters.layerStateIds?.includes(layer.stateId),
          );
        }

        const hasVulnerabilityFilters =
          filters.hasCriticalVulnerabilities != null ||
          filters.hasHighVulnerabilities != null ||
          filters.hasMediumVulnerabilities != null ||
          filters.hasLowVulnerabilities != null;

        if (hasVulnerabilityFilters) {
          filteredLayers = filteredLayers.filter((layer: any) => {
            const matches: boolean[] = [];

            if (filters.hasCriticalVulnerabilities != null) {
              matches.push(
                layer.criticalVulnerabilitiesCount >=
                  filters.hasCriticalVulnerabilities,
              );
            }

            if (filters.hasHighVulnerabilities != null) {
              matches.push(
                layer.highVulnerabilitiesCount >=
                  filters.hasHighVulnerabilities,
              );
            }

            if (filters.hasMediumVulnerabilities != null) {
              matches.push(
                layer.mediumVulnerabilitiesCount >=
                  filters.hasMediumVulnerabilities,
              );
            }

            if (filters.hasLowVulnerabilities != null) {
              matches.push(
                layer.lowVulnerabilitiesCount >= filters.hasLowVulnerabilities,
              );
            }

            return matches.some(Boolean);
          });
        }

        const totalCriticalVulnerabilities = filteredLayers.reduce(
          (sum: number, layer: any) =>
            sum + (layer.criticalVulnerabilitiesCount || 0),
          0,
        );

        const totalHighVulnerabilities = filteredLayers.reduce(
          (sum: number, layer: any) =>
            sum + (layer.highVulnerabilitiesCount || 0),
          0,
        );

        const totalMediumVulnerabilities = filteredLayers.reduce(
          (sum: number, layer: any) =>
            sum + (layer.mediumVulnerabilitiesCount || 0),
          0,
        );

        const totalLowVulnerabilities = filteredLayers.reduce(
          (sum: number, layer: any) =>
            sum + (layer.lowVulnerabilitiesCount || 0),
          0,
        );

        const isFinalized =
          finalRequestStateId !== undefined &&
          request.stateId === finalRequestStateId;

        return {
          ...request,
          isFinalized,
          assessmentLayers: filteredLayers,
          totalCriticalVulnerabilities,
          totalHighVulnerabilities,
          totalMediumVulnerabilities,
          totalLowVulnerabilities,
        };
      });

      const assetTotalCritical = requestsWithTotals.reduce(
        (sum: number, req: any) =>
          sum + (req.totalCriticalVulnerabilities || 0),
        0,
      );

      const assetTotalHigh = requestsWithTotals.reduce(
        (sum: number, req: any) => sum + (req.totalHighVulnerabilities || 0),
        0,
      );

      const assetTotalMedium = requestsWithTotals.reduce(
        (sum: number, req: any) => sum + (req.totalMediumVulnerabilities || 0),
        0,
      );

      const assetTotalLow = requestsWithTotals.reduce(
        (sum: number, req: any) => sum + (req.totalLowVulnerabilities || 0),
        0,
      );

      asset.accountable = this.generateFullname(asset.accountable);
      asset.responsible = this.generateFullname(asset.responsible);

      return {
        ...asset,
        accountableMembers,
        responsibleMembers,
        assessmentRequests: requestsWithTotals,
        totalCriticalVulnerabilities: assetTotalCritical,
        totalHighVulnerabilities: assetTotalHigh,
        totalMediumVulnerabilities: assetTotalMedium,
        totalLowVulnerabilities: assetTotalLow,
      };
    });

    return {
      data: transformedData,
      total,
    };
  }

  //------------------------------
  async getUsersRequests(
    query: FindAllAssessmentQueryDto,
    member: Member,
    memberRoles: Role[],
    actions: Action[],
  ) {
    const hasReadAccess = actions.some(
      (action) =>
        action.name === ActionEnum.Read &&
        action.process?.name === ProcessEnum.AssessmentRequest,
    );

    const queryBuilder = this.assessmentRequestRepository
      .createQueryBuilder('assessmentRequest')
      .leftJoinAndSelect('assessmentRequest.state', 'state')
      .leftJoinAndSelect(
        'assessmentRequest.assessmentLayers',
        'assessmentLayers',
      )
      .leftJoinAndSelect('assessmentLayers.assessmentType', 'assessmentType')
      .leftJoinAndSelect('assessmentRequest.environment', 'environment')
      .leftJoinAndSelect('assessmentRequest.asset', 'asset');

    if (!hasReadAccess) {
      const teams = await this.groupMembershipRepository.getUserTeamMembers(
        member.id,
      );

      const isApplicantManager = memberRoles.some(
        (role) => role.name === 'applicant manager',
      );

      if (isApplicantManager) {
        if (teams.length > 0) {
          queryBuilder.andWhere(
            '(assessmentRequest.applicantManagerId = :memberId OR assessmentRequest.applicantId IN (:...teams))',
            { memberId: member.id, teams },
          );
        } else {
          queryBuilder.andWhere(
            'assessmentRequest.applicantManagerId = :memberId',
            {
              memberId: member.id,
            },
          );
        }
      } else {
        if (teams.length > 0) {
          queryBuilder.andWhere(
            'assessmentRequest.applicantId IN (:...teams)',
            {
              teams,
            },
          );
        } else {
          return [[], 0];
        }
      }
    }

    if (query.requestNumber) {
      queryBuilder.andWhere(
        'assessmentRequest.requestNumber LIKE :requestNumber',
        {
          requestNumber: `%${query.requestNumber}%`,
        },
      );
    }

    if (query.assetName) {
      queryBuilder.andWhere('asset.title ILike :assetName', {
        assetName: `%${query.assetName}%`,
      });
    }

    if (query.baseline) {
      queryBuilder.andWhere(
        'COALESCE(assessmentRequest.assetToAuditBaseline, asset.baseline) ILIKE :baseline',
        { baseline: `%${query.baseline}%` },
      );
    }

    if (query.stateId) {
      queryBuilder.andWhere('assessmentRequest.stateId = :stateId', {
        stateId: query.stateId,
      });
    }

    if (query.environmentId) {
      queryBuilder.andWhere(
        'assessmentRequest.environmentId = :environmentId',
        {
          environmentId: query.environmentId,
        },
      );
    }

    if (query.title) {
      queryBuilder.andWhere('asset.title ILIKE :title', {
        title: `%${query.title}%`,
      });
    }

    if (query.environment) {
      queryBuilder.andWhere('environment.name ILIKE :environment', {
        environment: `%${query.environment}%`,
      });
    }

    if (query.state) {
      queryBuilder.andWhere('state.nameFa ILIKE :state', {
        state: `%${query.state}%`,
      });
    }

    const createdAtStart = query.createdAtStart
      ? new Date(query.createdAtStart)
      : null;
    const createdAtEnd = query.createdAtEnd
      ? new Date(query.createdAtEnd)
      : null;

    if (createdAtStart && createdAtEnd) {
      queryBuilder.andWhere(
        'assessmentRequest.createdAt BETWEEN :createdAtStart AND :createdAtEnd',
        {
          createdAtStart,
          createdAtEnd,
        },
      );
    } else if (createdAtStart) {
      queryBuilder.andWhere('assessmentRequest.createdAt >= :createdAtStart', {
        createdAtStart,
      });
    } else if (createdAtEnd) {
      queryBuilder.andWhere('assessmentRequest.createdAt <= :createdAtEnd', {
        createdAtEnd,
      });
    }

    const updatedAtStart = query.updatedAtStart
      ? new Date(query.updatedAtStart)
      : null;
    const updatedAtEnd = query.updatedAtEnd
      ? new Date(query.updatedAtEnd)
      : null;

    if (updatedAtStart && updatedAtEnd) {
      queryBuilder.andWhere(
        'assessmentRequest.updatedAt BETWEEN :updatedAtStart AND :updatedAtEnd',
        {
          updatedAtStart,
          updatedAtEnd,
        },
      );
    } else if (updatedAtStart) {
      queryBuilder.andWhere('assessmentRequest.updatedAt >= :updatedAtStart', {
        updatedAtStart,
      });
    } else if (updatedAtEnd) {
      queryBuilder.andWhere('assessmentRequest.updatedAt <= :updatedAtEnd', {
        updatedAtEnd,
      });
    }

    const allowedSortFields: ('updatedAt' | 'id' | 'createdAt')[] = [
      'updatedAt',
      'id',
      'createdAt',
    ]; // Add your fields here
    const allowedDirections: ('ASC' | 'DESC')[] = ['ASC', 'DESC'];

    const sortField: 'updatedAt' | 'id' | 'createdAt' =
      query.orderBy && allowedSortFields.includes(query.orderBy)
        ? query.orderBy
        : 'updatedAt';
    const sortDirection: 'ASC' | 'DESC' =
      query.orderDirection && allowedDirections.includes(query.orderDirection)
        ? query.orderDirection
        : 'DESC';

    queryBuilder.orderBy(`assessmentRequest.${sortField}`, sortDirection);
    queryBuilder.skip(query.skip).take(query.take);

    return queryBuilder.getManyAndCount();
  }

  //------------------------------
  async getAccessibleRequestIds(
    member: Member,
    memberRoles: Role[],
    actions: Action[],
  ): Promise<string[]> {
    const hasReadAccess = actions.some(
      (action) =>
        action.name === ActionEnum.Read &&
        action.process?.name === ProcessEnum.AssessmentRequest,
    );

    const qb = this.assessmentRequestRepository
      .createQueryBuilder('assessmentRequest')
      .select('assessmentRequest.id', 'id')
      .where('assessmentRequest.deletedAt IS NULL');

    if (!hasReadAccess) {
      const teams = await this.groupMembershipRepository.getUserTeamMembers(
        member.id,
      );
      const isApplicantManager = memberRoles.some(
        (role) => role.name === 'applicant manager',
      );

      if (isApplicantManager) {
        if (teams.length > 0) {
          qb.andWhere(
            '(assessmentRequest.applicantManagerId = :memberId OR assessmentRequest.applicantId IN (:...teams))',
            { memberId: member.id, teams },
          );
        } else {
          qb.andWhere('assessmentRequest.applicantManagerId = :memberId', {
            memberId: member.id,
          });
        }
      } else if (teams.length > 0) {
        qb.andWhere('assessmentRequest.applicantId IN (:...teams)', {
          teams,
        });
      } else {
        return [];
      }
    }

    const rows = await qb.getRawMany<{ id: string }>();
    return rows.map((row) => row.id);
  }

  //------------------------------
  private generateFullname(member: Member) {
    return `${member?.firstName} ${member?.lastName}`;
  }
}
