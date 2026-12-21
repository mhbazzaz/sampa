import { applicantData, requestLayerNames } from '../helpers/notification-data';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { formatInTimeZone } from 'date-fns-tz';
import { toJalaali } from 'jalaali-js';
import { I18nService } from 'nestjs-i18n';
import { ActionLogBufferService } from 'src/action-log/services/action-log-buffer.service';
import { ActionRepository } from 'src/action/repositories/action.repository';
import { LayerStates, RequestStates } from 'src/common/enums';
import { ActionLogStatusEnum } from 'src/common/enums/action-log.enum';
import { ActionEnum } from 'src/common/enums/action.enum';
import { CategoryEnum } from 'src/common/enums/category.enum';
import { ProcessEnum } from 'src/common/enums/process.enum';
import httpClient from 'src/common/helpers/http-client';
import { userMapperLevel1 } from 'src/common/helpers/user-mapper-level-1';
import { StateType } from 'src/common/types';
import { Member } from 'src/member/entities/member.entity';
import { MemberRepository } from 'src/member/repositories/member.repository';
import {
  NotificationEvent,
  NotificationService,
} from 'src/notification/notification.service';
import { ProcessRepository } from 'src/process/repositories/process.repository';
import { Role } from 'src/role/entities/role.entity';
import {
  filterPublicRequestSpecContents,
  hasApplicantRole,
} from 'src/spec/helpers/request-spec-privacy.helper';
import { RequestSpecItemRepository } from 'src/spec/repositories/request-spec-item.repository';
import { StateTransitionRepository } from 'src/state-transition/repositories/state-transition.repository';
import { StateTransitionService } from 'src/state-transition/services/state-transition.service';
import { State } from 'src/states/entities/state.entity';
import { StatesRepository } from 'src/states/repositories/state.repository';
import { TestcaseContent } from 'src/test-case/entities/testcase-content.entity';
import { TestcaseItem } from 'src/test-case/entities/testcase-item.entity';
import {
  filterTestcaseContents,
  getVisibleTestcaseTypes,
} from 'src/test-case/helpers/testcase-access';
import { TestcaseContentRepository } from 'src/test-case/repositories/test-case-content.repository';
import { Vault } from 'src/vault/vault';
import { DataSource, In, QueryRunner } from 'typeorm';
import { FindAllAssessmentLayersQueryDto } from '../dto/input/find-all-assessment-layers-query.dto';
import { UpdateAssessmentLayerAuditorsDto } from '../dto/input/update-assessment-layer-add-auditors.dto';
import { UpdateAssessmentLayerAddSAMsDto } from '../dto/input/update-assessment-layer-add-sam.dto';
import { UpdateAssessmentLayerAddSupervisorsDto } from '../dto/input/update-assessment-layer-add-supervisors.dto';
import { UpdateLayerAuditorsForDataMigrationDto } from '../dto/input/update-layer-add-auditors-data-migration.dto';
import { UpdateLayerAddSAMsForDataMigrationDto } from '../dto/input/update-layer-add-sam-data-migration.dto';
import { UpdateLayerAddSupervisorsForDataMigrationDto } from '../dto/input/update-layer-add-supervisors-data-migration.dto';
import { UpdateRequestLayerStatusByActionDto } from '../dto/input/update-request-layer-status-by-action.dto';
import { UpdateMultipleLayersByActionDto } from '../dto/input/update-request-layers-action.dto';
import { AssessmentLayer } from '../entities/assessment-layer.entity';
import { AssessmentRequest } from '../entities/assessment-request.entity';
import { AssessmentTeam } from '../entities/assessment-team.entity';
import {
  filterVisibleRequestSpecContents,
  getVisibleRequestSpecTypeIds,
} from '../helpers/request-spec-visibility.helper';
import {
  getVisibleVulnerabilityLayerIds,
  withVulnerabilityStatusVisibility,
} from '../helpers/vulnerability-status-access.helper';
import { AssessmentLayerRepository } from '../repositories/assessment-layer.repository';
import { AssessmentRequestRepository } from '../repositories/assessment-request.repository';

@Injectable()
export class AssessmentLayerService {
  constructor(
    private readonly assessmentLayerRepository: AssessmentLayerRepository,
    private readonly memberRepository: MemberRepository,
    private readonly requestSpecItemRepository: RequestSpecItemRepository,
    private readonly assessmentRequestRepository: AssessmentRequestRepository,
    private readonly stateTransitionRepository: StateTransitionRepository,
    private readonly stateTransitionService: StateTransitionService,
    private readonly processRepository: ProcessRepository,
    private readonly stateRepository: StatesRepository,
    private readonly i18nService: I18nService,
    private readonly actionRepository: ActionRepository,
    private readonly dataSource: DataSource,
    private readonly testcaseContentRepository: TestcaseContentRepository,
    private readonly actionLogBufferService: ActionLogBufferService,
    private readonly notificationService: NotificationService,
  ) {}

  //------------------------------
  async addSupervisor(
    data: UpdateAssessmentLayerAddSupervisorsDto,
    member: Member,
    memberRoles: Role[],
  ): Promise<boolean> {
    return this.assessmentLayerRepository.addSupervisor(
      data,
      member,
      memberRoles,
    );
  }

  //------------------------------
  async addSupervisorForDataMigration(
    data: UpdateLayerAddSupervisorsForDataMigrationDto,
  ): Promise<boolean> {
    return this.assessmentLayerRepository.addSupervisorForDataMigration(data);
  }

  //------------------------------
  async addSAM(
    data: UpdateAssessmentLayerAddSAMsDto,
    member: Member,
    memberRoles: Role[],
  ): Promise<boolean> {
    return this.assessmentLayerRepository.addSAM(data, member, memberRoles);
  }

  //------------------------------
  async addSAMForDataMigration(
    data: UpdateLayerAddSAMsForDataMigrationDto,
  ): Promise<boolean> {
    return this.assessmentLayerRepository.addSAMForDataMigration(data);
  }

  //------------------------------
  async addAuditors(
    data: UpdateAssessmentLayerAuditorsDto,
    member: Member,
    roles: Role[],
  ): Promise<boolean> {
    return this.assessmentLayerRepository.addAuditors(data, member, roles);
  }

  //------------------------------
  async addAuditorsForDataMigration(
    data: UpdateLayerAuditorsForDataMigrationDto,
  ): Promise<boolean> {
    return this.assessmentLayerRepository.addAuditorsForDataMigration(data);
  }

  //------------------------------
  async cartable(
    skip: number,
    take: number,
    memberRoles: Role[],
    memberId: string,
  ) {
    const actions = await this.actionRepository.findAll({
      select: { id: true, name: true },
      relations: { roles: true },
      where: {
        roles: { id: In(memberRoles.map((role) => role.id)) },
      },
    });

    const actionIds = actions.map((a) => a.id);
    // const actionNames = actions.map((a) => a.name);

    const stateTransitions = await this.stateTransitionRepository.findAll({
      where: { actionId: In(actionIds) },
      select: { currentStateId: true },
    });

    const allowedStateIds = stateTransitions.map((st) => st.currentStateId);

    if (allowedStateIds.length === 0) {
      return { result: [], count: 0 };
    }

    const [layers] = await this.assessmentLayerRepository.findAllPagination(
      skip,
      take,
      {
        where: {
          stateId: In(allowedStateIds),
          assessmentTeams: { memberId },
          assessmentType: {
            name: In(memberRoles.map((role) => role.name.split(' ')[0])),
          },
        },
        relations: {
          state: true,
          assessmentType: true,
          assessmentTeams: true,
          assessmentRequest: {
            state: true,
            asset: true,
          },
        },
        order: { createdAt: 'DESC' },
      },
    );

    // if (!actionNames.includes(ActionEnum.LayerSpecOnboardingAccept)) {
    //   return { result: layers, count: total };
    // }

    // const layerSpecOnboardingState = await this.getStateByNameAndProcessName(
    //   LayerStates.Onboarding,
    //   ProcessEnum.AssessmentLayer,
    // );

    const onboardingRequestState = await this.getStateByNameAndProcessName(
      RequestStates.Onboarding,
      ProcessEnum.AssessmentRequest,
    );

    const layerReEvaluationRequestedState =
      await this.getStateByNameAndProcessName(
        LayerStates.LayerReEvaluationRequested,
        ProcessEnum.AssessmentLayer,
      );

    const reEvaluationRequestedRequestState =
      await this.getStateByNameAndProcessName(
        RequestStates.ReEvaluationRequested,
        ProcessEnum.AssessmentRequest,
      );

    const layerAssessmentCompletedState =
      await this.getStateByNameAndProcessName(
        LayerStates.LayerAssessmentCompleted,
        ProcessEnum.AssessmentLayer,
      );

    const statusReportedRequestState = await this.getStateByNameAndProcessName(
      RequestStates.StatusReported,
      ProcessEnum.AssessmentRequest,
    );

    const restrictedLayerStateIds = new Set([
      layerReEvaluationRequestedState.id,
      layerAssessmentCompletedState.id,
    ]);

    const allowedRequestStateIds = new Set([
      onboardingRequestState.id,
      reEvaluationRequestedRequestState.id,
      statusReportedRequestState.id,
    ]);

    const filteredLayers = layers.filter((layer) => {
      if (!restrictedLayerStateIds.has(layer.stateId)) {
        return true;
      }

      return (
        layer.assessmentRequest &&
        allowedRequestStateIds.has(layer.assessmentRequest.stateId)
      );
    });

    return {
      result: filteredLayers,
      count: filteredLayers.length,
    };
  }

  //------------------------------
  async assessmentLayerFinalizeSpec(
    layerId: string,
    memberId: string,
    memberRoles: Role[],
  ) {
    const requestLayer = await this.assessmentLayerRepository.findOne({
      where: {
        id: layerId,
        assessmentTeams: { memberId },
      },
      relations: {
        assessmentType: true,
        assessmentTeams: {
          member: true,
        },
        assessmentRequest: {
          applicant: true,
          asset: true,
          requestSpecContents: {
            requestSpecItem: {
              assessmentType: true,
            },
          },
        },
      },
    });

    if (!requestLayer || !requestLayer.assessmentRequest) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
          args: { property: 'layer' },
        }),
      );
    }

    if (!requestLayer.assessmentRequest.asset) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
          args: { property: 'asset' },
        }),
      );
    }

    const currentRequestState = requestLayer.assessmentRequest.stateId;

    const { process, action } = await this.getProcessAndAction(
      ProcessEnum.AssessmentLayer,
      ActionEnum.OnboardingFinalizeSpecs,
    );

    const stateTransition = await this.stateTransitionService.getNextStatus({
      processId: process.id,
      actionId: action.id,
      currentStateId: requestLayer.stateId,
    });

    const queryRunner = this.dataSource.createQueryRunner();

    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      await queryRunner.manager.update(
        AssessmentLayer,
        { id: layerId },
        { stateId: stateTransition.id },
      );

      const allSpecItems = await this.requestSpecItemRepository.findAll({
        where: {
          assessmentType: { id: requestLayer.assessmentTypeId },
          environments: {
            id: requestLayer.assessmentRequest.environmentId,
          },
          assetTypeId: requestLayer.assessmentRequest.asset.assetTypeId,
        },
        relations: {
          assessmentType: true,
        },
      });

      const specCount =
        requestLayer.assessmentRequest.requestSpecContents?.filter(
          (requestSpecContent) =>
            requestSpecContent.requestSpecItem!.assessmentType!.findIndex(
              (element) => element.id === requestLayer.assessmentTypeId,
            ) > -1,
        ).length;

      if (!specCount || allSpecItems.length !== specCount) {
        throw new BadRequestException(
          this.i18nService.t('messages.ERROR_SPECS_NOT_FILLED_COMPLETELY'),
        );
      }

      const nextRequestState = await this.updateRequestIfAllLayersAccepted(
        queryRunner,
        requestLayer.assessmentRequest,
        stateTransition.id,
        ActionEnum.GroupReadyFinalizeSpecs,
        [
          ActionEnum.PendingLayerTestcasesSubmit,
          ActionEnum.LayerAssessmentCompletedAccept,
          ActionEnum.LayerAssessmentReviewAcceptBySAM,
          ActionEnum.LayerAssessmentReviewNeedModificationsBySAM,
          ActionEnum.LayerAssessmentCompletedFeedback,
          ActionEnum.LayerAssessmentReviewAccept,
          ActionEnum.LayerAssessmentReviewNeedModifications,
          ActionEnum.LayerAssessmentReviewFinish,
          ActionEnum.LayerAssessmentFulfilledReinstate,
          ActionEnum.RemediateLayerVulnerabilitiesFinalize,
          ActionEnum.RemediateLayerVulnerabilitiesDecline,
          ActionEnum.ReviewLayerRemediatesApprove,
          ActionEnum.ReviewLayerRemediatesReject,
        ],
      );

      if (nextRequestState) {
        const state = await this.stateRepository.findOne({
          where: {
            name: RequestStates.Onboarding,
            process: { name: ProcessEnum.AssessmentRequest },
          },
        });

        await this.actionLogBufferService.flushToActionLog(
          {
            assessmentRequestId: requestLayer.assessmentRequestId,
          },
          {
            userId: memberId,
            roleIds: memberRoles.map((role) => role.id),
            action: ActionEnum.OnboardingFinalizeSpecs,
            status: ActionLogStatusEnum.SUCCESS,
            assessmentRequestCurrentStateId: currentRequestState,
            assessmentRequestNextStateId: state?.id,
          },
          queryRunner,
        );
      }

      const layerPrevState = await this.stateRepository.findOne({
        where: {
          name: LayerStates.GroupReady,
          process: { name: ProcessEnum.AssessmentLayer },
        },
      });

      const layerNextState = await this.stateRepository.findOne({
        where: {
          name: LayerStates.Onboarding,
          process: { name: ProcessEnum.AssessmentLayer },
        },
      });

      await this.actionLogBufferService.flushToActionLog(
        {
          assessmentRequestId: requestLayer.assessmentRequestId,
          assessmentLayerId: requestLayer.id,
        },
        {
          userId: memberId,
          roleIds: memberRoles.map((role) => role.id),
          action: ActionEnum.OnboardingFinalizeSpecs,
          status: ActionLogStatusEnum.SUCCESS,
          assessmentRequestCurrentStateId: currentRequestState,
          assessmentRequestNextStateId: nextRequestState,
          assessmentLayerCurrentStateId: layerPrevState?.id,
          assessmentLayerNextStateId: layerNextState?.id,
        },
        queryRunner,
      );

      await queryRunner.commitTransaction();
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }

    const request = requestLayer.assessmentRequest;

    const assignedAuditors: Member[] = [
      ...new Map(
        (requestLayer.assessmentTeams ?? [])
          .filter(
            (team): team is typeof team & { member: Member } =>
              team.isMember === true && !!team.member,
          )
          .map((team) => [team.member.id, team.member]),
      ).values(),
    ];

    await this.sendOnboardingFinalizedNotification(
      request,
      requestLayer.assessmentType!.description,
      assignedAuditors,
    );

    return true;
  }

  //------------------------------
  async getUsersLayers(
    query: FindAllAssessmentLayersQueryDto,
    member: Member,
    memberRoles: Role[],
  ) {
    const actions = await this.actionRepository.findAll({
      select: { id: true, name: true, process: { name: true } },
      relations: ['process'],
      where: {
        roles: { id: In(memberRoles.map((memberRole) => memberRole.id)) },
      },
    });
    return this.assessmentLayerRepository.getUsersLayers(
      query,
      member,
      memberRoles,
      actions,
    );
  }

  //------------------------------
  async getOneAssessmentLayer(
    layerId: string,
    memberRoles: Role[],
    memberId: string,
  ) {
    const layer =
      await this.assessmentLayerRepository.getOneAssessmentLayerQueryBuilder(
        layerId,
        memberRoles,
        memberId,
      );

    if (!layer) {
      throw new NotFoundException(
        this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
          args: { property: 'layer' },
        }),
      );
    }

    const requestLayers = await this.assessmentRequestRepository.findOne({
      where: { id: layer.assessmentRequestId },
      relations: {
        assessmentLayers: {
          assessmentType: true,
          state: true,
          assessmentTeams: { member: true },
          assessmentRequest: {
            asset: true,
            requestSpecContents: true,
            testcaseContents: {
              testcaseItem: { testcaseGroup: true },
            },
            environment: true,
          },
        },
        asset: true,
        requestSpecContents: true,
        environment: true,
      },
    });

    if (!requestLayers) {
      throw new NotFoundException(
        this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
          args: { property: 'request' },
        }),
      );
    }

    if (layer.assessmentTeams && layer.assessmentTeams[0]) {
      await userMapperLevel1<AssessmentTeam>(layer.assessmentTeams, 'memberId');
    }

    // The request-level spec reader is separate from the operational layer
    // spec reader (which must remain available during onboarding).
    // Query the same action/process/role relation used by the authorization
    // guard, rather than relying on a partially selected process relation.
    const roleIds = memberRoles.map((role) => role.id);
    const [requestSpecAction, layerSpecAction, privateSpecAction] =
      await Promise.all([
        this.actionRepository.findOne({
          where: {
            name: In([ActionEnum.ReadSpecs, ActionEnum.ReadPublicSpecs]),
            process: { name: ProcessEnum.AssessmentRequest },
            roles: { id: In(roleIds) },
          },
        }),
        this.actionRepository.findOne({
          where: {
            name: ActionEnum.ReadSpecs,
            process: { name: ProcessEnum.AssessmentLayer },
            roles: { id: In(roleIds) },
          },
        }),
        this.actionRepository.findOne({
          where: {
            name: ActionEnum.ReadSpecs,
            process: { name: ProcessEnum.AssessmentRequest },
            roles: { id: In(roleIds) },
          },
        }),
      ]);
    const canReadLayerSpecs = !!layerSpecAction;
    const restrictPrivateSpecs = hasApplicantRole(memberRoles);
    const canReadPrivateSpecs =
      !restrictPrivateSpecs &&
      !!privateSpecAction &&
      memberRoles.some((role) => role.category === CategoryEnum.INTERNAL);
    const requestSpecAssessmentTypeIds = requestSpecAction
      ? getVisibleRequestSpecTypeIds(
          layer,
          requestLayers.assessmentLayers ?? [],
        )
      : [];
    const canViewRequestSpecs = requestSpecAssessmentTypeIds.length > 0;
    // Return the allowed definitions with the already authorized layer detail.
    // The read-only layer page must not depend on a second request-scoped API.
    const requestSpecItems = canViewRequestSpecs
      ? (
          await this.requestSpecItemRepository.findAll({
            where: {
              assessmentType: { id: In(requestSpecAssessmentTypeIds) },
              environments: requestLayers.environmentId
                ? { id: requestLayers.environmentId }
                : undefined,
              assetTypeId: requestLayers.asset?.assetTypeId || undefined,
              isPrivate: canReadPrivateSpecs ? undefined : false,
            },
            order: { createdAt: 'DESC' },
          })
        ).map(({ id, value }) => ({ id, value }))
      : [];

    // Preserve the existing publication rules for request-level readers.
    // Operational layer access must not override applicant privacy.
    const restrictToPublishedSpecs =
      !canReadLayerSpecs &&
      memberRoles.some((role) =>
        ['applicant', 'applicant manager', 'ciso', 'STO'].includes(role.name),
      );
    if (restrictToPublishedSpecs || restrictPrivateSpecs) {
      const contents = layer.assessmentRequest?.requestSpecContents;
      const visibleSpecContents = restrictToPublishedSpecs
        ? filterVisibleRequestSpecContents(
            contents,
            requestSpecAssessmentTypeIds,
            canReadPrivateSpecs,
          )
        : filterPublicRequestSpecContents(contents);
      const visibleSpecIds = new Set(
        visibleSpecContents.map((content) => content.id),
      );
      for (const relatedLayer of [
        layer,
        ...(requestLayers.assessmentLayers ?? []),
      ]) {
        if (relatedLayer.assessmentRequest) {
          relatedLayer.assessmentRequest.requestSpecContents = (
            relatedLayer.assessmentRequest.requestSpecContents ?? []
          ).filter((content) => visibleSpecIds.has(content.id));
        }
      }
    }

    const visibleTypes = await getVisibleTestcaseTypes(
      this.dataSource,
      layer.assessmentRequestId,
      memberId,
      memberRoles,
    );
    const editableTypes = await getVisibleTestcaseTypes(
      this.dataSource,
      layer.assessmentRequestId,
      memberId,
      memberRoles,
      true,
    );
    for (const relatedLayer of [
      layer,
      ...(requestLayers.assessmentLayers ?? []),
    ]) {
      if (relatedLayer.assessmentRequest) {
        relatedLayer.assessmentRequest.testcaseContents =
          filterTestcaseContents(
            relatedLayer.assessmentRequest.testcaseContents,
            visibleTypes,
          );
      }
    }

    const visibleVulnerabilityLayerIds = await getVisibleVulnerabilityLayerIds(
      this.dataSource,
      requestLayers,
      memberId,
      memberRoles,
    );

    return {
      canViewVulnerabilityStatus: visibleVulnerabilityLayerIds.size > 0,
      requestSpecAssessmentTypeIds,
      canViewRequestSpecs,
      requestSpecItems,
      layer: {
        ...withVulnerabilityStatusVisibility(
          layer,
          visibleVulnerabilityLayerIds,
        ),
        canViewTestcases: visibleTypes.length > 0,
        canEditTestcases: editableTypes.includes(layer.assessmentTypeId),
        assessmentTeams: requestLayers.assessmentLayers?.find(
          (assessmentLayer) =>
            assessmentLayer.assessmentTypeId === layer.assessmentTypeId,
        )?.assessmentTeams,
      },
      requestLayers: requestLayers.assessmentLayers?.map((relatedLayer) =>
        withVulnerabilityStatusVisibility(
          relatedLayer,
          visibleVulnerabilityLayerIds,
        ),
      ),
    };
  }

  //------------------------------
  async provideTestCases(layerId: string, member: Member, memberRoles: Role[]) {
    const layer = await this.assessmentLayerRepository.findOne({
      where: { id: layerId },
      relations: {
        assessmentType: true,
        assessmentTeams: {
          member: true,
        },
        assessmentRequest: {
          asset: true,
          applicant: true,
          assessmentLayers: { assessmentType: true },
          testcaseContents: {
            testcaseItem: true,
          },
        },
      },
    });

    if (!layer) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
          args: { property: 'layer' },
        }),
      );
    }

    if (!layer.assessmentRequest) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
          args: { property: 'request' },
        }),
      );
    }

    if (!layer.assessmentRequest.asset) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
          args: { property: 'asset' },
        }),
      );
    }

    const editableTypes = await getVisibleTestcaseTypes(
      this.dataSource,
      layer.assessmentRequestId,
      member.id,
      memberRoles,
      true,
    );
    if (!editableTypes.includes(layer.assessmentTypeId)) {
      throw new ForbiddenException();
    }

    const layerCurrentStateId = layer.stateId;
    const finalizedAt = new Date();

    try {
      await this.dataSource.transaction(async (manager) => {
        const criticalities =
          await this.testcaseContentRepository.getLatestLayerCriticalityCounts(
            layerId,
          );

        const { process: layerProcess, action: layerAction } =
          await this.getProcessAndAction(
            ProcessEnum.AssessmentLayer,
            ActionEnum.PendingLayerTestcasesSubmit,
          );

        const stateTransition = await this.stateTransitionService.getNextStatus(
          {
            processId: layerProcess.id,
            actionId: layerAction.id,
            currentStateId: layer.stateId,
          },
        );

        await manager.update(
          AssessmentLayer,
          { id: layerId },
          {
            stateId: stateTransition.id,
            criticalVulnerabilitiesCount: +criticalities.blockerCount,
            highVulnerabilitiesCount: +criticalities.highCount,
            mediumVulnerabilitiesCount: +criticalities.mediumCount,
            lowVulnerabilitiesCount: +criticalities.lowCount,
            notApplicableCount: +criticalities.notApplicableCount,
          },
        );

        await this.actionLogBufferService.flushToActionLog(
          {
            assessmentRequestId: layer.assessmentRequestId,
            assessmentLayerId: layer.id,
          },
          {
            userId: member.id,
            roleIds: memberRoles.map((role) => role.id),
            action: ActionEnum.PendingLayerTestcasesSubmit,
            status: ActionLogStatusEnum.SUCCESS,
            assessmentRequestCurrentStateId:
              layer.assessmentRequest.stateId ?? null,
            assessmentRequestNextStateId:
              layer.assessmentRequest.stateId ?? null,
            assessmentLayerCurrentStateId: layerCurrentStateId,
            assessmentLayerNextStateId: stateTransition.id,
          },
        );
      });
    } catch (error) {
      throw error;
    }

    const supervisor = layer.assessmentTeams?.find(
      (team) => team.isLead === true && team.member,
    )?.member;

    if (!supervisor) {
      throw new BadRequestException(
        'Assessment layer supervisor was not found',
      );
    }

    await this.sendSupervisorAcceptanceNotification(
      layer.assessmentRequest,
      layer.assessmentType!.description,
      [supervisor],
      finalizedAt,
    );

    return true;
  }

  //------------------------------
  public async getStateByNameAndProcessName(
    StateType: StateType,
    processName: ProcessEnum,
  ): Promise<State> {
    const process = await this.processRepository.findOneBy({
      name: processName,
    });
    if (!process) {
      throw new BadRequestException(`Process not found: ${processName}`);
    }

    const state = await this.stateRepository.findOneBy({
      name: StateType,
      processId: process.id,
    });

    if (!state) {
      throw new BadRequestException(
        `State "${StateType}" not found in process "${processName}"`,
      );
    }

    return state;
  }

  //------------------------------
  private async updateRequestIfAllLayersInStates(
    queryRunner: QueryRunner,
    assessmentRequestId: string,
    allowedStateIds: string[],
    targetActionName: string,
  ) {
    const layers = await queryRunner.manager.find(AssessmentLayer, {
      where: { assessmentRequestId },
      select: { stateId: true },
    });

    const allInAllowedStates = layers.every((layer: AssessmentLayer) =>
      allowedStateIds.includes(layer.stateId),
    );

    if (allInAllowedStates) {
      const [process, currentAssessmentRequest] = await Promise.all([
        this.processRepository.findOne({
          where: { name: ProcessEnum.AssessmentRequest },
        }),
        queryRunner.manager.findOne(AssessmentRequest, {
          where: { id: assessmentRequestId },
          select: { stateId: true },
        }),
      ]);

      if (!process || !currentAssessmentRequest) {
        throw new InternalServerErrorException(
          'AssessmentRequest or Process not found',
        );
      }

      const action = await this.actionRepository.findOne({
        where: {
          name: targetActionName,
          processId: process.id,
        },
      });

      if (!action) {
        throw new BadRequestException(
          this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
            args: { property: 'action' },
          }),
        );
      }

      const nextRequestState = await this.stateTransitionService.getNextStatus({
        processId: process.id,
        actionId: action.id,
        currentStateId: currentAssessmentRequest.stateId,
      });

      await queryRunner.manager.update(
        AssessmentRequest,
        { id: assessmentRequestId },
        { stateId: nextRequestState.id },
      );
    }
  }

  //------------------------------
  async provideStatusReported(
    layerId: string,
    data: UpdateRequestLayerStatusByActionDto,
    member: Member,
    memberRoles: Role[],
  ) {
    const currentDate = new Date();

    const requestLayer = await this.assessmentLayerRepository.findOne({
      where: { id: layerId },
      relations: {
        assessmentType: true,
        assessmentTeams: {
          member: true,
        },
        assessmentRequest: {
          asset: true,
          ciso: true,
          applicant: true,
          assessmentLayers: { assessmentType: true },
          applicantManager: true,
        },
      },
    });

    if (!requestLayer || !requestLayer.assessmentRequest) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
          args: { property: 'layer' },
        }),
      );
    }

    const layerCurrentStateId = requestLayer.stateId;
    const currentRequestState = requestLayer.assessmentRequest.stateId;

    let nextRequestState: string | undefined;
    let stateTransition: State | undefined;

    const { process, action } = await this.getProcessAndAction(
      ProcessEnum.AssessmentLayer,
      data.action,
    );

    stateTransition = await this.stateTransitionService.getNextStatus({
      processId: process.id,
      actionId: action.id,
      currentStateId: requestLayer.stateId,
    });

    if (!stateTransition) {
      throw new BadRequestException(
        `No valid state transition for action "${data.action}" from state "${requestLayer.stateId}"`,
      );
    }

    const queryRunner = this.dataSource.createQueryRunner();

    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      await queryRunner.manager.update(
        AssessmentLayer,
        { id: layerId },
        {
          stateId: stateTransition.id,
        },
      );

      if (data.action === ActionEnum.LayerAssessmentReviewFinish) {
        nextRequestState = await this.updateRequestIfAllLayersAccepted(
          queryRunner,
          requestLayer.assessmentRequest,
          stateTransition.id,
          ActionEnum.UnderAnalysisWrapUp,
        );

        if (nextRequestState) {
          const state = await this.stateRepository.findOne({
            where: {
              name: RequestStates.StatusReported,
              process: { name: ProcessEnum.AssessmentRequest },
            },
          });

          await this.actionLogBufferService.flushToActionLog(
            {
              assessmentRequestId: requestLayer.assessmentRequestId,
            },
            {
              userId: member.id,
              roleIds: memberRoles.map((role) => role.id),
              action: ActionEnum.OnboardingFinalizeSpecs,
              status: ActionLogStatusEnum.SUCCESS,
              assessmentRequestCurrentStateId: currentRequestState,
              assessmentRequestNextStateId: state?.id,
            },
            queryRunner,
          );
        }
      } else if (data.action === ActionEnum.LayerAssessmentFulfilledReinstate) {
        const currentRequest = await queryRunner.manager.findOne(
          AssessmentRequest,
          {
            where: { id: requestLayer.assessmentRequestId },
            relations: { state: true },
          },
        );

        if (currentRequest?.state?.name === RequestStates.StatusReported) {
          const { process, action } = await this.getProcessAndAction(
            ProcessEnum.AssessmentRequest,
            ActionEnum.StatusReportedNeedChanges,
          );

          stateTransition = await this.stateTransitionService.getNextStatus({
            processId: process.id,
            actionId: action.id,
            currentStateId: currentRequest.stateId,
          });

          nextRequestState = stateTransition.id;

          await queryRunner.manager.update(
            AssessmentRequest,
            { id: requestLayer.assessmentRequestId },
            { stateId: stateTransition.id },
          );
        }
      }

      await this.actionLogBufferService.flushToActionLog(
        {
          assessmentRequestId: requestLayer.assessmentRequestId,
          assessmentLayerId: requestLayer.id,
        },
        {
          userId: member.id,
          roleIds: memberRoles.map((role) => role.id),
          action: data.action as ActionEnum,
          status: ActionLogStatusEnum.SUCCESS,
          assessmentRequestCurrentStateId: currentRequestState,
          assessmentRequestNextStateId: nextRequestState,
          assessmentLayerCurrentStateId: layerCurrentStateId,
          assessmentLayerNextStateId: stateTransition?.id,
          createdAt: currentDate,
        },
        queryRunner,
      );

      if (
        data.action === ActionEnum.LayerAssessmentFinalReview &&
        memberRoles.find((role) => role.name === 'ciso')
      ) {
        const state = await this.stateRepository.findOne({
          where: { name: LayerStates.LayerAssessmentFinalReview },
        });

        if (!state) {
          throw new BadRequestException(
            this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
              args: { property: 'state' },
            }),
          );
        }

        const action = await this.actionRepository.findOne({
          where: { name: ActionEnum.LayerAssessmentReviewAccept },
        });

        if (!action) {
          throw new BadRequestException(
            this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
              args: { property: 'action' },
            }),
          );
        }

        const layerProcess = await this.processRepository.findOne({
          where: { name: ProcessEnum.AssessmentLayer },
        });

        if (!layerProcess) {
          throw new BadRequestException(
            this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
              args: { property: 'process' },
            }),
          );
        }

        const nextStateTransition =
          await this.stateTransitionService.getNextStatus({
            processId: layerProcess.id,
            actionId: action.id,
            currentStateId: state.id,
          });

        if (!nextStateTransition) {
          throw new BadRequestException(
            'No valid state transition for LayerAssessmentReviewAccept',
          );
        }

        let iterationCount = requestLayer.iterationCount;

        if (data.action === ActionEnum.LayerAssessmentFinalReview) {
          iterationCount = iterationCount + 1;
        }

        await queryRunner.manager.update(
          AssessmentLayer,
          { id: requestLayer.id },
          { stateId: nextStateTransition.id, iterationCount },
        );

        currentDate.setSeconds(currentDate.getSeconds() + 1);

        await this.actionLogBufferService.flushToActionLog(
          {
            assessmentRequestId: requestLayer.assessmentRequestId,
            assessmentLayerId: requestLayer.id,
          },
          {
            userId: member.id,
            roleIds: memberRoles.map((role) => role.id),
            action: data.action as ActionEnum,
            status: ActionLogStatusEnum.SUCCESS,
            assessmentRequestCurrentStateId: null,
            assessmentRequestNextStateId: null,
            assessmentLayerCurrentStateId: stateTransition.id,
            assessmentLayerNextStateId: nextStateTransition.id,
            createdAt: currentDate,
          },
          queryRunner,
        );
      }

      await queryRunner.commitTransaction();
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }

    if (data.action === ActionEnum.LayerAssessmentCompletedAccept) {
      const assignedSams: Member[] = [
        ...new Map(
          (requestLayer.assessmentTeams ?? [])
            .filter(
              (team): team is typeof team & { member: Member } =>
                team.isSAM === true && !!team.member,
            )
            .map((team) => [team.member.id, team.member]),
        ).values(),
      ];

      await this.sendSamAcceptanceNotification(
        requestLayer.assessmentRequest,
        requestLayer.assessmentType!.description,
        assignedSams,
        currentDate,
      );
    }

    if (data.action === ActionEnum.LayerAssessmentCompletedFeedback) {
      const assignedAuditors: Member[] = [
        ...new Map(
          (requestLayer.assessmentTeams ?? [])
            .filter(
              (team): team is typeof team & { member: Member } =>
                team.isMember === true && !!team.member,
            )
            .map((team) => [team.member.id, team.member]),
        ).values(),
      ];

      await this.sendAuditorFeedbackProvidedNotification(
        requestLayer.assessmentRequest,
        requestLayer.assessmentType!.description,
        assignedAuditors,
        currentDate,
      );
    }

    if (data.action === ActionEnum.LayerAssessmentReviewAcceptBySAM) {
      await this.sendSamReviewAcceptedNotification(
        requestLayer.assessmentRequest,
        requestLayer.assessmentType!.description,
        currentDate,
      );
    }

    if (
      data.action === ActionEnum.LayerAssessmentReviewNeedModificationsBySAM
    ) {
      const supervisorTeam = (requestLayer.assessmentTeams ?? []).find(
        (team) => team.isLead === true && !!team.member,
      );

      const supervisor = supervisorTeam?.member;

      if (!supervisor) {
        throw new BadRequestException(
          'Assigned Supervisor was not found for this assessment layer',
        );
      }

      await this.sendSupervisorReviewNeedModificationsNotification(
        requestLayer.assessmentRequest,
        supervisor,
        requestLayer.assessmentType!.description,
        currentDate,
      );
    }

    if (data.action === ActionEnum.LayerAssessmentFinalReview) {
      await this.sendLayerFinalReviewNotification(
        requestLayer.assessmentRequest,
        requestLayer.assessmentType!.description,
        currentDate,
      );
    }

    if (data.action === ActionEnum.LayerAssessmentReviewNeedModifications) {
      const assignedSams: Member[] = [
        ...new Map(
          (requestLayer.assessmentTeams ?? [])
            .filter(
              (team): team is typeof team & { member: Member } =>
                team.isSAM === true && !!team.member,
            )
            .map((team) => [team.member.id, team.member]),
        ).values(),
      ];

      await this.sendSamReviewNeedModificationsNotification(
        requestLayer.assessmentRequest,
        requestLayer.assessmentType!.description,
        assignedSams,
        currentDate,
      );
    }

    if (data.action === ActionEnum.LayerAssessmentReviewAccept) {
      await this.sendLayerReviewAcceptedNotification(
        requestLayer.assessmentRequest,
        requestLayer.assessmentType!.description,
        currentDate,
      );
    }

    if (
      data.action === ActionEnum.LayerAssessmentReviewFinish &&
      nextRequestState
    ) {
      await this.sendLayerReviewFinishedNotification(requestLayer, currentDate);
    }

    if (data.action === ActionEnum.LayerAssessmentReviewNeedModifications) {
      const assignedSams: Member[] = [
        ...new Map(
          (requestLayer.assessmentTeams ?? [])
            .filter(
              (team): team is typeof team & { member: Member } =>
                team.isSAM === true && !!team.member,
            )
            .map((team) => [team.member.id, team.member]),
        ).values(),
      ];

      await this.notifySamsOfReviewModifications(
        requestLayer.assessmentRequest,
        requestLayer.assessmentType!.name,
        assignedSams,
        currentDate,
      );
    }

    if (data.action === ActionEnum.LayerReportIssuedRemark) {
      const assignedSams: Member[] = [
        ...new Map(
          (requestLayer.assessmentTeams ?? [])
            .filter(
              (team): team is typeof team & { member: Member } =>
                team.isSAM === true && !!team.member,
            )
            .map((team) => [team.member.id, team.member]),
        ).values(),
      ];

      await this.sendSamLayerReportIssuedRemarkNotification(
        requestLayer.assessmentRequest,
        requestLayer.assessmentType!.description,
        assignedSams,
        currentDate,
      );
    }

    if (data.action === ActionEnum.LayerReportIssuedRefer) {
      await this.sendLayerReportIssuedReferNotification(
        requestLayer.assessmentRequest,
        requestLayer.assessmentType!.description,
        currentDate,
      );
    }

    if (data.action === ActionEnum.RemediateLayerVulnerabilitiesFinalize) {
      const supervisor = (requestLayer.assessmentTeams ?? []).find(
        (team) => team.isLead === true && !!team.member,
      )?.member;

      if (!supervisor) {
        throw new BadRequestException(
          'Assigned Supervisor was not found for this assessment layer',
        );
      }

      await this.sendLayerRemediationSubmittedForReviewNotification(
        requestLayer.assessmentRequest,
        requestLayer.assessmentType!.description,
        supervisor,
        currentDate,
      );
    }

    if (data.action === ActionEnum.RemediateLayerVulnerabilitiesDecline) {
      await this.sendLayerRemediationDeclinedNotification(
        requestLayer.assessmentRequest,
        requestLayer.assessmentType!.description,
        currentDate,
      );
    }

    if (data.action === ActionEnum.ReviewLayerRemediatesApprove) {
      const supervisor = (requestLayer.assessmentTeams ?? []).find(
        (team) => team.isLead === true && !!team.member,
      )?.member;

      if (!supervisor) {
        throw new BadRequestException(
          'Assigned Supervisor was not found for this assessment layer',
        );
      }

      await this.sendLayerReassessmentRequestedNotification(
        requestLayer.assessmentRequest,
        supervisor,
        requestLayer.assessmentType!.description,
        currentDate,
      );
    }

    if (data.action === ActionEnum.ReviewLayerRemediatesReject) {
      await this.sendLayerRemediationRejectedNotification(
        requestLayer.assessmentRequest,
        requestLayer.assessmentType!.description,
        currentDate,
      );
    }

    if (data.action === ActionEnum.LayerReEvaluationRequestedAccept) {
      await this.sendLayerRemediationAcceptedNotification(
        requestLayer,
        currentDate,
      );
    }

    if (data.action === ActionEnum.LayerAssessmentFulfilledReinstate) {
      const supervisor = (requestLayer.assessmentTeams ?? []).find(
        (team) => team.isLead === true && !!team.member,
      )?.member;

      if (!supervisor) {
        throw new BadRequestException(
          'Assigned Supervisor was not found for this assessment layer',
        );
      }

      await this.sendLayerReopenedNotification(
        requestLayer.assessmentRequest,
        supervisor,
        requestLayer.assessmentType!.description,
        currentDate,
      );
    }

    return true;
  }

  //------------------------------
  async updateMultipleLayersByAction(
    data: UpdateMultipleLayersByActionDto,
    member: Member,
    memberRoles: Role[],
  ) {
    const { layerIds } = data;

    const requestLayers = await this.assessmentLayerRepository.findAll({
      where: { id: In(layerIds) },
      relations: {
        assessmentType: true,
        assessmentTeams: {
          member: true,
        },
        assessmentRequest: {
          asset: true,
          applicant: true,
        },
      },
    });

    if (!requestLayers || requestLayers.length === 0) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
          args: { property: 'layer' },
        }),
      );
    }

    const allHaveSameId = requestLayers.every(
      (obj, index, arr) => obj.stateId === arr[0].stateId,
    );

    if (!allHaveSameId) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
          args: { property: 'state transition' },
        }),
      );
    }

    const { process, action } = await this.getProcessAndAction(
      ProcessEnum.AssessmentLayer,
      data.action,
    );

    const stateTransition = await this.stateTransitionService.getNextStatus({
      processId: process.id,
      actionId: action.id,
      currentStateId: requestLayers[0].stateId,
    });

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      await queryRunner.manager.update(
        AssessmentLayer,
        { id: In(layerIds) },
        { stateId: stateTransition.id },
      );

      let nextRequestState: string | undefined;

      if (data.action === ActionEnum.LayerAssessmentFulfilledReinstate) {
        const currentRequest = await queryRunner.manager.findOne(
          AssessmentRequest,
          {
            where: { id: requestLayers[0].assessmentRequestId },
            relations: { state: true },
          },
        );

        if (currentRequest?.state?.name === 'statusReported') {
          const { process, action } = await this.getProcessAndAction(
            ProcessEnum.AssessmentRequest,
            ActionEnum.StatusReportedNeedChanges,
          );

          const requestStateTransition =
            await this.stateTransitionService.getNextStatus({
              processId: process.id,
              actionId: action.id,
              currentStateId: currentRequest.stateId,
            });

          nextRequestState = requestStateTransition.id;

          await queryRunner.manager.update(
            AssessmentRequest,
            { id: requestLayers[0].assessmentRequestId },
            { stateId: requestStateTransition.id },
          );
        }
      }

      for (const requestLayer of requestLayers) {
        await this.actionLogBufferService.flushToActionLog(
          {
            assessmentRequestId: requestLayer.assessmentRequestId,
            assessmentLayerId: requestLayer.id,
          },
          {
            userId: member.id,
            roleIds: memberRoles.map((r) => r.id),
            action: data.action as ActionEnum,
            status: ActionLogStatusEnum.SUCCESS,
            assessmentRequestCurrentStateId:
              requestLayer.assessmentRequest?.stateId,
            assessmentRequestNextStateId: nextRequestState,
            assessmentLayerCurrentStateId: requestLayer.stateId,
            assessmentLayerNextStateId: stateTransition.id,
          },
          queryRunner,
        );
      }

      await queryRunner.commitTransaction();
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }

    if (data.action === ActionEnum.LayerAssessmentFulfilledReinstate) {
      for (const requestLayer of requestLayers) {
        const supervisor = (requestLayer.assessmentTeams ?? []).find(
          (team) => team.isLead === true && !!team.member,
        )?.member;

        if (!supervisor) {
          throw new BadRequestException(
            `Assigned Supervisor was not found for assessment layer ${requestLayer.id}`,
          );
        }

        await this.sendLayerReopenedNotification(
          requestLayer.assessmentRequest!,
          supervisor,
          requestLayer.assessmentType!.description,
          new Date(),
        );
      }
    }

    return true;
  }

  //------------------------------
  async provideReEvaluationRequested(
    layerId: string,
    data: UpdateRequestLayerStatusByActionDto,
    member: Member,
    memberRoles: Role[],
  ) {
    const requestLayer = await this.assessmentLayerRepository.findOne({
      where: { id: layerId },
      relations: { assessmentRequest: true },
    });

    if (!requestLayer || !requestLayer.assessmentRequest) {
      console.log(`Layer not found with id: ${layerId}`);
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
          args: { property: 'layer' },
        }),
      );
    }
    const layerCurrentStateId = requestLayer.stateId;
    const currentRequestState = requestLayer.assessmentRequest.stateId;

    const { process, action } = await this.getProcessAndAction(
      ProcessEnum.AssessmentLayer,
      data.action,
    );

    const stateTransition = await this.stateTransitionService.getNextStatus({
      processId: process.id,
      actionId: action.id,
      currentStateId: requestLayer.stateId,
    });

    if (!stateTransition) {
      throw new BadRequestException(
        `No valid transition for action "${data.action}" from state "${requestLayer.stateId}"`,
      );
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      await queryRunner.manager.update(
        AssessmentLayer,
        { id: layerId },
        { stateId: stateTransition.id },
      );

      let nextRequestState: string | undefined;

      if (data.action === ActionEnum.LayerReEvaluationRequestedAccept) {
        nextRequestState = await this.updateRequestIfAllLayersAccepted(
          queryRunner,
          requestLayer.assessmentRequest!,
          stateTransition.id,
          ActionEnum.LayerReEvaluationRequestedAccept,
        );
      } else if (data.action === ActionEnum.LayerReEvaluationRequestedReject) {
        const currentRequest = await queryRunner.manager.findOne(
          AssessmentRequest,
          {
            where: { id: requestLayer.assessmentRequestId },
            relations: { state: true },
          },
        );

        if (currentRequest?.state?.name === 'reEvaluationRequested') {
          const { process, action } = await this.getProcessAndAction(
            ProcessEnum.AssessmentRequest,
            ActionEnum.LayerReEvaluationRequestedReject,
          );

          const reqTransition = await this.stateTransitionService.getNextStatus(
            {
              processId: process.id,
              actionId: action.id,
              currentStateId: currentRequest.stateId,
            },
          );

          if (!reqTransition) {
            throw new BadRequestException(
              `Invalid request state transition when rejecting re-evaluation`,
            );
          }

          nextRequestState = reqTransition.id;

          await queryRunner.manager.update(
            AssessmentRequest,
            { id: requestLayer.assessmentRequestId },
            { stateId: reqTransition.id },
          );
        }
      }

      await this.actionLogBufferService.flushToActionLog(
        {
          assessmentRequestId: requestLayer.assessmentRequestId,
          assessmentLayerId: requestLayer.id,
        },
        {
          userId: member.id,
          roleIds: memberRoles.map((r) => r.id),
          action: data.action as ActionEnum,
          status: ActionLogStatusEnum.SUCCESS,
          assessmentRequestCurrentStateId: currentRequestState,
          assessmentRequestNextStateId: nextRequestState,
          assessmentLayerCurrentStateId: layerCurrentStateId,
          assessmentLayerNextStateId: stateTransition.id,
        },
        queryRunner,
      );

      await queryRunner.commitTransaction();
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }

    return true;
  }

  //------------------------------
  private async getProcessAndAction(
    processName: ProcessEnum,
    actionName: string,
  ) {
    const process = await this.processRepository.findOneBy({
      name: processName,
    });
    if (!process) {
      throw new InternalServerErrorException(
        `Process not found: ${processName}`,
      );
    }

    const action = await this.actionRepository.findOneBy({
      name: actionName,
      processId: process.id,
    });
    if (!action) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
          args: { property: 'action' },
        }),
      );
    }

    return { process, action };
  }

  //------------------------------
  private async updateRequestIfAllLayersAccepted(
    queryRunner: QueryRunner,
    assessmentRequest: AssessmentRequest,
    expectedStateId: string,
    targetActionName: string,
    nextActions?: ActionEnum[],
  ) {
    const layers = await queryRunner.manager.find(AssessmentLayer, {
      where: { assessmentRequestId: assessmentRequest.id },
      select: { stateId: true },
    });

    const expectedStateIds = [expectedStateId];

    if (nextActions) {
      const process = await this.processRepository.findOne({
        where: { name: ProcessEnum.AssessmentLayer },
      });
      if (!process) {
        throw new InternalServerErrorException(
          `Process not found: ${ProcessEnum.AssessmentLayer}`,
        );
      }
      for (let i = 0; i < nextActions.length; i++) {
        const element = nextActions[i];

        console.log(element);

        const action = await this.actionRepository.findOne({
          where: {
            name: element,
            processId: process.id,
          },
        });

        if (!action) {
          throw new BadRequestException(
            this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
              args: { property: 'action' },
            }),
          );
        }

        const nextRequestState =
          await this.stateTransitionService.getAllNextStatus({
            processId: process.id,
            actionId: action.id,
          });

        expectedStateIds.push(
          ...nextRequestState.map((nextRequestState) => nextRequestState.id),
        );
      }
    }

    const allAccepted = layers.every((layer: AssessmentLayer) =>
      expectedStateIds.includes(layer.stateId),
    );

    if (allAccepted) {
      const process = await this.processRepository.findOne({
        where: { name: ProcessEnum.AssessmentRequest },
      });

      if (!process) {
        throw new InternalServerErrorException(
          `Process not found: ${ProcessEnum.AssessmentRequest}`,
        );
      }

      if (!assessmentRequest) {
        throw new InternalServerErrorException(
          'AssessmentRequest not found in transaction',
        );
      }

      const action = await this.actionRepository.findOne({
        where: {
          name: targetActionName,
          processId: process.id,
        },
      });

      if (!action) {
        throw new BadRequestException(
          this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
            args: { property: 'action' },
          }),
        );
      }

      const nextRequestState = await this.stateTransitionService.getNextStatus({
        processId: process.id,
        actionId: action.id,
        currentStateId: assessmentRequest.stateId,
      });

      await queryRunner.manager.update(
        AssessmentRequest,
        { id: assessmentRequest.id },
        { stateId: nextRequestState.id },
      );

      return nextRequestState.id;
    }

    return undefined;
  }

  //------------------------------
  private async sendOnboardingFinalizedNotification(
    request: AssessmentRequest,
    assessmentLayer: string,
    auditors: Member[],
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_ONBOARDING_FINALIZED',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;

    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request onboarding finalized notification event type was not found',
      );
    }

    // const applicantEmail = `${request.applicant?.username}@isc.co.ir`;
    const applicantEmail = 'k_hayrapetian@isc.co.ir';

    if (!applicantEmail) {
      throw new BadRequestException(
        'Assessment request applicant email was not found',
      );
    }

    // const auditorEmails = [
    //   ...new Set(
    //     auditors
    //       .map((auditor) => `${auditor.username}@isc.co.ir`)
    //       .filter(Boolean),
    //   ),
    // ];
    const auditorEmails = ['k_hayrapetian@isc.co.ir'];
    const onboardingFinalizedDateTime = request.updatedAt ?? new Date();

    await this.notificationService.sendNotification({
      sourceId: request.id,
      eventTypeId: notificationEvent.id,
      identifier: request.id,
      data: {
        Email: {
          To: [applicantEmail],
          ...(auditorEmails.length > 0 && {
            Bcc: auditorEmails,
          }),
        },
        Template_Data: {
          RequestNumber: request.requestNumber,
          AssessmentLayer: assessmentLayer,
          AssetName: request.asset?.title,
          AssetBaseline: request.assetToAuditBaseline,
          OnboardingFinalizedDateTime: this.formatJalaliDateTime(
            onboardingFinalizedDateTime,
          ),
        },
      },
      scheduledAt: new Date().toISOString(),
      maxRetryCount: 3,
    });
  }

  //------------------------------
  private async sendSupervisorAcceptanceNotification(
    request: AssessmentRequest,
    assessmentLayer: string,
    supervisors: Member[],
    finalizedAt: Date = new Date(),
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_SUPERVISOR_ACCEPTANCE',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;

    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request supervisor acceptance notification event type was not found',
      );
    }

    // const supervisorEmails = [
    //   ...new Set(
    //     supervisors
    //       .map((supervisor) => supervisor.username)
    //       .filter((username): username is string => Boolean(username))
    //       .map((username) => `${username}@isc.co.ir`),
    //   ),
    // ];
    const supervisorEmails = ['k_hayrapetian@isc.co.ir'];

    if (!supervisorEmails.length) {
      return;
    }

    const applicantName = [
      request.applicant?.firstName,
      request.applicant?.lastName,
    ]
      .filter(Boolean)
      .join(' ');

    await this.notificationService.sendNotification({
      sourceId: request.id,
      eventTypeId: notificationEvent.id,
      identifier: request.id,
      data: {
        Email: {
          To: supervisorEmails,
        },
        Template_Data: {
          RequestNumber: request.requestNumber,
          AssessmentLayer: assessmentLayer,
          AssessmentLayers: requestLayerNames(request),
          AssetName: request.asset?.title,
          AssetBaseline: request.assetToAuditBaseline,
          ApplicantName: applicantName,
          Applicant: {
            OrganizationUnit: request.applicant?.departmentName ?? '',
          },
          OnboardingFinalizeSpecsDateTime: this.formatJalaliDateTime(finalizedAt),
        },
      },
      scheduledAt: new Date().toISOString(),
      maxRetryCount: 3,
    });
  }

  //------------------------------
  private async sendSamAcceptanceNotification(
    request: AssessmentRequest,
    assessmentLayer: string,
    sams: Member[],
    completedAt: Date = new Date(),
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_SAM_ACCEPTANCE',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;

    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request SAM acceptance notification event type was not found',
      );
    }

    // const samEmails = [
    //   ...new Set(
    //     sams
    //       .filter((sam) => !!sam.username)
    //       .map((sam) => `${sam.username}@isc.co.ir`),
    //   ),
    // ];
    const samEmails = ['k_hayrapetian@isc.co.ir'];

    if (!samEmails.length) {
      return;
    }

    await this.notificationService.sendNotification({
      sourceId: request.id,
      eventTypeId: notificationEvent.id,
      identifier: request.id,
      data: {
        Email: {
          To: samEmails,
        },
        Template_Data: {
          RequestNumber: request.requestNumber,
          AssessmentLayer: assessmentLayer,
          AssetName: request.asset?.title,
          AssetBaseline: request.assetToAuditBaseline,
          LayerAssessmentCompletedAcceptDateTime:
            this.formatJalaliDateTime(completedAt),
        },
      },
      scheduledAt: new Date().toISOString(),
      maxRetryCount: 3,
    });
  }

  //------------------------------
  private async sendAuditorFeedbackProvidedNotification(
    request: AssessmentRequest,
    assessmentLayer: string,
    auditors: Member[],
    feedbackDate: Date = new Date(),
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_AUDITOR_FEEDBACK_PROVIDED',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;

    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request Auditor feedback provided notification event type was not found',
      );
    }

    // const auditorEmails = [
    //   ...new Set(
    //     auditors
    //       .filter((auditor) => !!auditor.username)
    //       .map((auditor) => `${auditor.username}@isc.co.ir`),
    //   ),
    // ];
    const auditorEmails = ['k_hayrapetian@isc.co.ir'];

    if (!auditorEmails.length) {
      return;
    }

    await this.notificationService.sendNotification({
      sourceId: request.id,
      eventTypeId: notificationEvent.id,
      identifier: request.id,
      data: {
        Email: {
          To: auditorEmails,
        },
        Template_Data: {
          RequestNumber: request.requestNumber,
          AssessmentLayer: assessmentLayer,
          AssetName: request.asset?.title,
          AssetBaseline: request.assetToAuditBaseline,
          LayerAssessmentCompletedFeedbackDateTime:
            this.formatJalaliDateTime(feedbackDate),
        },
      },
      scheduledAt: new Date().toISOString(),
      maxRetryCount: 3,
    });
  }

  //------------------------------
  private async sendSamReviewAcceptedNotification(
    request: AssessmentRequest,
    assessmentLayer: string,
    reviewedAt: Date = new Date(),
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_SAM_REVIEW_ACCEPTED',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;

    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request SAM review accepted notification event type was not found',
      );
    }

    // const ciso = await this.memberRepository.findCiso();
    // const allSTOs = await this.memberRepository.findSTOs();

    // const cisoEmails = [`${ciso.username}@isc.co.ir`];
    // const stoEmails = allSTOs.map((sto) => `${sto.username}@isc.co.ir`);

    const cisoEmails = `k_hayrapetian@isc.co.ir`;
    const stoEmails = `m_bazzaz@isc.co.ir`;

    const recipientEmails = [cisoEmails, stoEmails];

    const uniqueRecipientEmails = [
      ...new Set(recipientEmails.filter((email): email is string => !!email)),
    ];

    if (!uniqueRecipientEmails.length) {
      throw new BadRequestException(
        'CISO and STO email addresses were not found for this assessment request',
      );
    }

    await this.notificationService.sendNotification({
      sourceId: request.id,
      eventTypeId: notificationEvent.id,
      identifier: request.id,
      data: {
        Email: {
          To: uniqueRecipientEmails,
        },
        Template_Data: {
          RequestNumber: request.requestNumber,
          AssessmentLayer: assessmentLayer,
          AssetName: request.asset?.title,
          AssetBaseline: request.assetToAuditBaseline,
          LayerAssessmentReviewAcceptBySAMDateTime:
            this.formatJalaliDateTime(reviewedAt),
        },
      },
      scheduledAt: new Date().toISOString(),
      maxRetryCount: 3,
    });
  }

  //------------------------------
  private async sendSupervisorReviewNeedModificationsNotification(
    request: AssessmentRequest,
    supervisor: Member,
    assessmentLayer: string,
    reviewedAt: Date = new Date(),
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_SAM_REVIEW_NEED_MODIFICATIONS',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;

    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request SAM review need modifications notification event type was not found',
      );
    }

    if (!supervisor.username) {
      throw new BadRequestException(
        'Assigned Supervisor username was not found',
      );
    }

    // const supervisorEmail = `${supervisor.username}@isc.co.ir`;
    const supervisorEmail = 'k_hayrapetian@isc.co.ir';

    await this.notificationService.sendNotification({
      sourceId: request.id,
      eventTypeId: notificationEvent.id,
      identifier: request.id,
      data: {
        Email: {
          To: [supervisorEmail],
        },
        Template_Data: {
          RequestNumber: request.requestNumber,
          AssessmentLayer: assessmentLayer,
          AssetName: request.asset?.title,
          AssetBaseline: request.assetToAuditBaseline,
          LayerAssessmentReviewNeedModificationsBySAMDateTime:
            this.formatJalaliDateTime(reviewedAt),
        },
      },
      scheduledAt: new Date().toISOString(),
      maxRetryCount: 3,
    });
  }

  //------------------------------
  private async sendLayerFinalReviewNotification(
    request: AssessmentRequest,
    assessmentLayer: string,
    reviewedAt: Date = new Date(),
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_LAYER_FINAL_REVIEW',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;

    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request layer final review notification event type was not found',
      );
    }

    // const ciso = await this.memberRepository.findCiso();
    // const allSTOs = await this.memberRepository.findSTOs();

    // const cisoEmails = [`${ciso.username}@isc.co.ir`];
    // const stoEmails = allSTOs.map((sto) => `${sto.username}@isc.co.ir`);

    const cisoEmails = ['k_hayrapetian@isc.co.ir'];
    const stoEmails = ['m_bazzaz@isc.co.ir'];
    const uniqueRecipientEmails = [...new Set([...cisoEmails, ...stoEmails])];

    if (!uniqueRecipientEmails.length) {
      throw new BadRequestException(
        'CISO and STO email addresses were not found for this assessment request',
      );
    }

    await this.notificationService.sendNotification({
      sourceId: request.id,
      eventTypeId: notificationEvent.id,
      identifier: request.id,
      data: {
        Email: {
          To: uniqueRecipientEmails,
        },
        Template_Data: {
          RequestNumber: request.requestNumber,
          AssessmentLayer: assessmentLayer,
          AssetName: request.asset?.title,
          AssetBaseline: request.assetToAuditBaseline,
          LayerAssessmentFinalReviewDateTime:
            this.formatJalaliDateTime(reviewedAt),
        },
      },
      scheduledAt: new Date().toISOString(),
      maxRetryCount: 3,
    });
  }

  //------------------------------
  private async sendSamReviewNeedModificationsNotification(
    request: AssessmentRequest,
    assessmentLayer: string,
    sams: Member[],
    reviewedAt: Date = new Date(),
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_LAYER_REVIEW_NEED_MODIFICATIONS',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;

    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request layer review need modifications notification event type was not found',
      );
    }

    // const samEmails = [
    //   ...new Set(
    //     sams
    //       .filter((sam) => !!sam.username)
    //       .map((sam) => `${sam.username}@isc.co.ir`),
    //   ),
    // ];
    const samEmails = ['k_hayrapetian@isc.co.ir'];

    if (!samEmails.length) {
      return;
    }

    await this.notificationService.sendNotification({
      sourceId: request.id,
      eventTypeId: notificationEvent.id,
      identifier: request.id,
      data: {
        Email: {
          To: samEmails,
        },
        Template_Data: {
          RequestNumber: request.requestNumber,
          AssessmentLayer: assessmentLayer,
          AssetName: request.asset?.title,
          AssetBaseline: request.assetToAuditBaseline,
          LayerAssessmentReviewNeedModificationsDateTime:
            this.formatJalaliDateTime(reviewedAt),
        },
      },
      scheduledAt: new Date().toISOString(),
      maxRetryCount: 3,
    });
  }

  //------------------------------
  private async sendLayerReviewAcceptedNotification(
    request: AssessmentRequest,
    assessmentLayer: string,
    reviewedAt: Date = new Date(),
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_LAYER_REVIEW_ACCEPTED',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;
    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request layer review accepted notification event type was not found',
      );
    }

    if (!request.applicantManager) {
      throw new BadRequestException(
        'Assessment request Applicant Manager was not found',
      );
    }

    const getMemberEmail = (member?: Member | null): string | undefined => {
      if (member?.username) {
        return `${member.username}@isc.co.ir`;
      }

      return undefined;
    };

    let applicantManagerEmail = getMemberEmail(request.applicantManager);
    if (!applicantManagerEmail) {
      throw new BadRequestException(
        'Applicant Manager email address was not found',
      );
    }

    const applicantSuperior = request.applicant?.username
      ? await this.getUserSuperior(request.applicant.username)
      : null;

    const applicantManagerSuperior = request.applicantManager?.username
      ? await this.getUserSuperior(request.applicantManager.username)
      : null;

    const infoRecipientEmails = [
      getMemberEmail(request.applicant),
      `${applicantSuperior.username}@isc.co.ir`,
      `${applicantManagerSuperior.username}@isc.co.ir`,
    ];

    let ccEmails = [
      ...new Set(
        infoRecipientEmails.filter(
          (email): email is string =>
            !!email && email !== applicantManagerEmail,
        ),
      ),
    ];

    applicantManagerEmail = 'k_hayrapetian@isc.co.ir';
    ccEmails = ['m_bazzaz'];

    await this.notificationService.sendNotification({
      sourceId: request.id,
      eventTypeId: notificationEvent.id,
      identifier: request.id,
      data: {
        Email: {
          To: [applicantManagerEmail],
          ...(ccEmails.length > 0 && {
            Cc: ccEmails,
          }),
        },
        Template_Data: {
          RequestNumber: request.requestNumber,
          AssessmentLayer: assessmentLayer,
          AssetName: request.asset?.title,
          AssetBaseline: request.assetToAuditBaseline,
          LayerAssessmentReviewAcceptDateTime:
            this.formatJalaliDateTime(reviewedAt),
        },
      },
      scheduledAt: new Date().toISOString(),
      maxRetryCount: 3,
    });
  }

  //------------------------------
  private async sendLayerReviewFinishedNotification(
    layer: AssessmentLayer,
    reviewedAt: Date = new Date(),
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const request = layer.assessmentRequest!;
    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_LAYER_REVIEW_FINISHED',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;
    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request layer review finished notification event type was not found',
      );
    }

    const getMemberEmail = (member?: Member | null): string | undefined => {
      if (member?.username) {
        return `${member.username}@isc.co.ir`;
      }
      return undefined;
    };

    const applicantSuperior = request.applicant?.username
      ? await this.getUserSuperior(request.applicant.username)
      : null;

    const applicantManagerSuperior = request.applicantManager?.username
      ? await this.getUserSuperior(request.applicantManager.username)
      : null;

    const allSTOs = await this.memberRepository.findSTOs();
    const stoEmails = allSTOs.map((sto) => `${sto.username}@isc.co.ir`);

    const stakeholderEmails = [
      ...(request.applicantManager
        ? [getMemberEmail(request.applicantManager)]
        : []),

      ...(request.applicant ? [getMemberEmail(request.applicant)] : []),

      ...(applicantManagerSuperior?.username
        ? [`${applicantManagerSuperior.username}@isc.co.ir`]
        : []),

      ...(applicantSuperior?.username
        ? [`${applicantSuperior.username}@isc.co.ir`]
        : []),

      ...stoEmails,
    ];

    const assessmentTeams = (request.assessmentLayers ?? []).flatMap(
      (layer) => layer.assessmentTeams ?? [],
    );

    const samEmails = assessmentTeams
      .filter((team) => team.isSAM === true)
      .map((team) => getMemberEmail(team.member));

    const supervisorEmails = assessmentTeams
      .filter((team) => team.isLead === true)
      .map((team) => getMemberEmail(team.member));

    let recipientEmails = [
      ...new Set(
        [...stakeholderEmails, ...samEmails, ...supervisorEmails].filter(
          (email): email is string => !!email,
        ),
      ),
    ];

    if (!recipientEmails.length) {
      throw new BadRequestException(
        'No recipient email addresses were found for the assessment request completion notification',
      );
    }

    const layers = await this.assessmentLayerRepository.findAll({
      where: { assessmentRequestId: layer.assessmentRequestId },
      relations: { assessmentType: true },
    });

    const assessmentLayerNames = [
      ...new Set(
        (layers ?? [])
          .map((layer) => layer.assessmentType?.description)
          .filter((description): description is string => !!description),
      ),
    ];

    if (!assessmentLayerNames.length && layer.assessmentType?.description) {
      assessmentLayerNames.push(layer.assessmentType.description);
    }

    const assessmentLayersText = assessmentLayerNames.length
      ? new Intl.ListFormat('en', {
          style: 'long',
          type: 'conjunction',
        }).format(assessmentLayerNames)
      : 'Not specified';

    recipientEmails = ['k_hayrapetian@isc.co.ir', 'm_bazzaz@isc.co.ir'];

    await this.notificationService.sendNotification({
      sourceId: request.id,
      eventTypeId: notificationEvent.id,
      identifier: request.id,
      data: {
        Email: {
          To: recipientEmails,
        },
        Template_Data: {
          RequestNumber: request.requestNumber,
          AssetName: request.asset?.title,
          AssetBaseline: request.assetToAuditBaseline,
          AssessmentLayers: assessmentLayersText,
          AssessmentLayer: layer.assessmentType?.description || layer.assessmentType?.name,
          LayerAssessmentReviewFinishDateTime:
            this.formatJalaliDateTime(reviewedAt),
        },
      },
      scheduledAt: new Date().toISOString(),
      maxRetryCount: 3,
    });
  }

  //------------------------------
  private async notifySamsOfReviewModifications(
    request: AssessmentRequest,
    assessmentLayer: string,
    sams: Member[],
    reviewedAt: Date = new Date(),
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_LAYER_REVIEW_CHANGES_REQUIRED',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;

    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request layer review need modifications notification event type was not found',
      );
    }

    // const samEmails = [
    //   ...new Set(
    //     sams
    //       .filter((sam) => !!sam.username)
    //       .map((sam) => `${sam.username}@isc.co.ir`),
    //   ),
    // ];
    const samEmails = ['k_hayrapetian@isc.co.ir'];

    if (!samEmails.length) {
      return;
    }

    await this.notificationService.sendNotification({
      sourceId: request.id,
      eventTypeId: notificationEvent.id,
      identifier: request.id,
      data: {
        Email: {
          To: samEmails,
        },
        Template_Data: {
          RequestNumber: request.requestNumber,
          AssessmentLayer: assessmentLayer,
          AssetName: request.asset?.title,
          AssetBaseline: request.assetToAuditBaseline,
          LayerAssessmentReviewNeedModificationsDateTime:
            this.formatJalaliDateTime(reviewedAt),
        },
      },
      scheduledAt: new Date().toISOString(),
      maxRetryCount: 3,
    });
  }

  //------------------------------
  private async sendSamLayerReportIssuedRemarkNotification(
    request: AssessmentRequest,
    assessmentLayer: string,
    sams: Member[],
    remarkDate: Date = new Date(),
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_LAYER_REPORT_ISSUED_REMARK',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;

    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request layer report issued remark notification event type was not found',
      );
    }

    // const samEmails = [
    //   ...new Set(
    //     sams
    //       .filter((sam) => !!sam.username)
    //       .map((sam) => `${sam.username}@isc.co.ir`),
    //   ),
    // ];
    const samEmails = ['k_hayrapetian@isc.co.ir'];

    if (!samEmails.length) {
      return;
    }

    await this.notificationService.sendNotification({
      sourceId: request.id,
      eventTypeId: notificationEvent.id,
      identifier: request.id,
      data: {
        Email: {
          To: samEmails,
        },
        Template_Data: {
          RequestNumber: request.requestNumber,
          AssessmentLayer: assessmentLayer,
          AssessmentLayers: requestLayerNames(request),
          AssetName: request.asset?.title,
          AssetBaseline: request.assetToAuditBaseline,
          LayerReportIssuedRemarkDateTime:
            this.formatJalaliDateTime(remarkDate),
        },
      },
      scheduledAt: new Date().toISOString(),
      maxRetryCount: 3,
    });
  }

  //------------------------------
  private async sendLayerReportIssuedReferNotification(
    request: AssessmentRequest,
    assessmentLayer: string,
    referredAt: Date = new Date(),
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_LAYER_REPORT_REFERRED_FOR_REMEDIATION',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;

    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request layer report referred for remediation notification event type was not found',
      );
    }

    // const applicantEmail = `${request.applicant!.username}@isc.co.ir`;
    const applicantEmail = 'k_hayrapetian@isc.co.ir';

    if (!applicantEmail) {
      throw new BadRequestException(
        'Assessment request applicant email was not found',
      );
    }

    await this.notificationService.sendNotification({
      sourceId: request.id,
      eventTypeId: notificationEvent.id,
      identifier: request.id,
      data: {
        Email: {
          To: [applicantEmail],
        },
        Template_Data: {
          RequestNumber: request.requestNumber,
          AssessmentLayer: assessmentLayer,
          AssetName: request.asset?.title,
          AssetBaseline: request.assetToAuditBaseline,
          LayerReportIssuedReferDateTime: this.formatJalaliDateTime(referredAt),
        },
      },
      scheduledAt: new Date().toISOString(),
      maxRetryCount: 3,
    });
  }

  //------------------------------
  private async sendLayerRemediationSubmittedForReviewNotification(
    request: AssessmentRequest,
    assessmentLayer: string,
    supervisor: Member,
    finalizedAt: Date = new Date(),
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_LAYER_REMEDIATION_SUBMITTED_FOR_REVIEW',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;

    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request layer remediation submitted for review notification event type was not found',
      );
    }

    // const supervisorEmail = `${supervisor.username}@isc.co.ir`;
    const supervisorEmail = 'k_hayrapetian@isc.co.ir';
    if (!supervisorEmail) {
      throw new BadRequestException('Assigned Supervisor email was not found');
    }

    await this.notificationService.sendNotification({
      sourceId: request.id,
      eventTypeId: notificationEvent.id,
      identifier: request.id,
      data: {
        Email: {
          To: [supervisorEmail],
        },
        Template_Data: {
          RequestNumber: request.requestNumber,
          AssessmentLayer: assessmentLayer,
          AssetName: request.asset?.title,
          AssetBaseline: request.assetToAuditBaseline,
          RemediateLayerVulnerabilitiesFinalizeDateTime:
            this.formatJalaliDateTime(finalizedAt),
        },
      },
      scheduledAt: new Date().toISOString(),
      maxRetryCount: 3,
    });
  }

  //------------------------------
  private async sendLayerRemediationDeclinedNotification(
    request: AssessmentRequest,
    assessmentLayer: string,
    declinedAt: Date = new Date(),
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_LAYER_REMEDIATION_DECLINED',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;
    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request layer remediation declined notification event type was not found',
      );
    }

    // const ciso = await this.memberRepository.findCiso();
    // const allSTOs = await this.memberRepository.findSTOs();

    // const cisoEmails = [`${ciso.username}@isc.co.ir`];
    // const stoEmails = allSTOs.map((sto) => `${sto.username}@isc.co.ir`);

    const cisoEmails = [`k_hayrapetian@isc.co.ir`];
    const stoEmails = [`m_bazzaz@isc.co.ir`];

    const ccEmails = [
      ...new Set(
        stoEmails.filter((email) => !!email && !cisoEmails.includes(email)),
      ),
    ];

    await this.notificationService.sendNotification({
      sourceId: request.id,
      eventTypeId: notificationEvent.id,
      identifier: request.id,
      data: {
        Email: {
          To: cisoEmails,
          ...(ccEmails.length > 0 && {
            Cc: ccEmails,
          }),
        },
        Template_Data: {
          RequestNumber: request.requestNumber,
          AssessmentLayer: assessmentLayer,
          AssessmentLayers: requestLayerNames(request),
          ...applicantData(request),
          AssetName: request.asset?.title,
          AssetBaseline: request.assetToAuditBaseline,
          RemediateLayerVulnerabilitiesDeclineDateTime:
            this.formatJalaliDateTime(declinedAt),
        },
      },
      scheduledAt: new Date().toISOString(),
      maxRetryCount: 3,
    });
  }

  //------------------------------
  private async sendLayerReassessmentRequestedNotification(
    request: AssessmentRequest,
    supervisor: Member,
    assessmentLayer: string,
    approvedAt: Date = new Date(),
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_LAYER_REASSESSMENT_REQUESTED', //???????????????????????
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;

    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request layer reassessment requested notification event type was not found',
      );
    }

    // const supervisorEmail = `${supervisor.username}@isc.co.ir`;
    const supervisorEmail = 'k_hayrapetian@isc.co.ir';

    await this.notificationService.sendNotification({
      sourceId: request.id,
      eventTypeId: notificationEvent.id,
      identifier: request.id,
      data: {
        Email: {
          To: [supervisorEmail],
        },
        Template_Data: {
          RequestNumber: request.requestNumber,
          AssessmentLayer: assessmentLayer,
          AssetName: request.asset?.title,
          AssetBaseline: request.assetToAuditBaseline,
          ReviewLayerRemediatesApproveDateTime:
            this.formatJalaliDateTime(approvedAt),
        },
      },
      scheduledAt: new Date().toISOString(),
      maxRetryCount: 3,
    });
  }

  //------------------------------
  private async sendLayerRemediationRejectedNotification(
    request: AssessmentRequest,
    assessmentLayer: string,
    rejectedAt: Date = new Date(),
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_LAYER_REMEDIATION_REJECTED',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;

    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request layer remediation rejected notification event type was not found',
      );
    }

    // const applicantEmail = `${request.applicant!.username}@isc.co.ir`;
    const applicantEmail = 'k_hayrapetian@isc.co.ir';
    if (!applicantEmail) {
      throw new BadRequestException(
        'Assessment request applicant email was not found',
      );
    }

    await this.notificationService.sendNotification({
      sourceId: request.id,
      eventTypeId: notificationEvent.id,
      identifier: request.id,
      data: {
        Email: {
          To: [applicantEmail],
        },
        Template_Data: {
          RequestNumber: request.requestNumber,
          AssessmentLayer: assessmentLayer,
          AssetName: request.asset?.title,
          AssetBaseline: request.assetToAuditBaseline,
          ReviewLayerRemediatesRejectDateTime:
            this.formatJalaliDateTime(rejectedAt),
        },
      },
      scheduledAt: new Date().toISOString(),
      maxRetryCount: 3,
    });
  }

  //------------------------------
  private async sendLayerReopenedNotification(
    request: AssessmentRequest,
    supervisor: Member,
    assessmentLayer: string,
    reopenedAt: Date = new Date(),
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_LAYER_REOPENED',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;

    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request layer reopened notification event type was not found',
      );
    }

    // const supervisorEmail = `${supervisor.username}@isc.co.ir`;
    const supervisorEmail = 'k_hayrapetian@isc.co.ir';
    if (!supervisorEmail) {
      throw new BadRequestException('Assigned Supervisor email was not found');
    }

    await this.notificationService.sendNotification({
      sourceId: request.id,
      eventTypeId: notificationEvent.id,
      identifier: request.id,
      data: {
        Email: {
          To: [supervisorEmail],
        },
        Template_Data: {
          RequestNumber: request.requestNumber,
          AssessmentLayer: assessmentLayer,
          ...applicantData(request),
          AssetName: request.asset?.title,
          AssetBaseline: request.assetToAuditBaseline,
          LayerAssessmentFulfilledReinstateDateTime:
            this.formatJalaliDateTime(reopenedAt),
        },
      },
      scheduledAt: new Date().toISOString(),
      maxRetryCount: 3,
    });
  }

  //------------------------------
  private async sendLayerRemediationAcceptedNotification(
    layer: AssessmentLayer,
    acceptedAt: Date = new Date(),
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const request = layer.assessmentRequest;
    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_LAYER_REMEDIATION_ACCEPTED',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;

    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request layer remediation accepted notification event type was not found',
      );
    }

    // const auditorEmails = [
    //   ...new Set(
    //     (layer.assessmentTeams ?? [])
    //       .filter((team) => team.isMember === true && !!team.member?.username)
    //       .map((team) => `${team.member!.username}@isc.co.ir`),
    //   ),
    // ];

    const auditorEmails = ['k_hayrapetian@isc.co.ir'];
    if (!auditorEmails.length) {
      throw new BadRequestException(
        'No assigned auditors were found for the assessment layer remediation accepted notification',
      );
    }

    await this.notificationService.sendNotification({
      sourceId: request.id,
      eventTypeId: notificationEvent.id,
      identifier: request.id,
      data: {
        Email: {
          To: auditorEmails,
        },
        Template_Data: {
          RequestNumber: request.requestNumber,
          AssetName: request.asset?.title,
          AssetBaseline: request.assetToAuditBaseline,
          AssessmentLayer: layer.assessmentType?.name,
          AssessmentLayers: requestLayerNames(request),
          ...applicantData(request),
          ReviewLayerRemediatesAcceptDateTime:
            this.formatJalaliDateTime(acceptedAt),
        },
      },
      scheduledAt: new Date().toISOString(),
      maxRetryCount: 3,
    });
  }

  //------------------------------
  async compareLayerTestcases(layerId: string): Promise<{
    missingTestcases: TestcaseItem[];
    extraTestcases: TestcaseContent[];
    isValid: boolean;
  }> {
    const layer = await this.assessmentLayerRepository.findOne({
      where: { id: layerId },
      relations: [
        'assessmentRequest',
        'assessmentRequest.testcaseContents',
        'assessmentRequest.testcaseContents.testcaseItem',
        'assessmentType',
        'assessmentType.testcaseGroups',
        'assessmentType.testcaseGroups.testcaseItems',
      ],
    });

    if (!layer) {
      throw new NotFoundException(
        this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
          args: { property: 'Assessment Layer' },
        }),
      );
    }

    const requestContents = layer.assessmentRequest?.testcaseContents ?? [];

    const requiredItems =
      layer.assessmentType?.testcaseGroups
        ?.flatMap((group) => group.testcaseItems ?? [])
        ?.filter((item) => !item.isOptional) ?? [];

    const { missing, extra } = this.compareTestcases(
      requestContents,
      requiredItems,
    );

    return {
      missingTestcases: missing,
      extraTestcases: extra,
      isValid: missing.length === 0,
    };
  }

  //------------------------------
  async getUserSuperior(username: string): Promise<any | null> {
    try {
      const currentUsers = await this.fetchEmployeesInternal({
        ADUserName: this.toAdUserName(username),
      });

      const currentUser = currentUsers[0];

      if (!currentUser) {
        throw new BadRequestException('User not found in IDP');
      }

      const managerId = this.normalizeHrmsId(currentUser.ManagerId);

      if (!managerId) {
        return null;
      }

      const managerUsers = await this.fetchEmployeesInternal({
        EmployeeId: managerId,
      });

      const superior = managerUsers[0];

      if (!superior) {
        return null;
      }

      const adUserName = superior.ADUserName;

      return {
        ...superior,
        username: adUserName?.replace(/^iranet\\/i, '') ?? null,
      };
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }

      console.error(`Failed to fetch superior for ${username}:`, error);

      throw new InternalServerErrorException(
        'Failed to retrieve user superior',
      );
    }
  }

  //------------------------------
  private async fetchEmployeesInternal(
    params: Record<string, unknown> = {},
  ): Promise<any[]> {
    const { IDP_SERVICE_INTERNAL_TOKEN, IDP_SERVICE_URL } =
      await this.getIdpConfig();
    const url = `${IDP_SERVICE_URL}/idp/api/v1/auth/get-all-employees-internal-without-paginate`;
    const requestParams = { GetInternalUsers: true, ...params };

    try {
      const { data } = await httpClient.get(url, {
        params: requestParams,
        headers: {
          'x-internal-communication-token': IDP_SERVICE_INTERNAL_TOKEN,
          accept: '*/*',
        },
      });
      return this.unwrapEmployeeList(data);
    } catch (error: any) {
      throw error;
    }
  }

  //------------------------------
  private toAdUserName(username: string): string {
    if (!username) {
      return username;
    }

    return username.includes('\\') ? username : `iranet\\${username}`;
  }

  //------------------------------
  private normalizeHrmsId(id: unknown): string | undefined {
    if (id === null || id === undefined) {
      return undefined;
    }

    const value = String(id).trim();
    return value.length > 0 ? value : undefined;
  }

  //------------------------------
  private async getIdpConfig() {
    const IDP_SERVICE_INTERNAL_TOKEN = await Vault.instance.get(
      'IDP_SERVICE_INTERNAL_TOKEN',
      'share',
    );
    const IDP_SERVICE_URL = await Vault.instance.get('IDP_SERVICE_URL');
    return { IDP_SERVICE_INTERNAL_TOKEN, IDP_SERVICE_URL };
  }

  //------------------------------
  unwrapEmployeeList(payload: unknown): any[] {
    if (Array.isArray(payload)) {
      return payload;
    }

    if (payload && typeof payload === 'object') {
      const data = (payload as { data?: unknown }).data;
      if (Array.isArray(data)) {
        return data;
      }
      if (data && typeof data === 'object') {
        const nested = (data as { data?: unknown }).data;
        if (Array.isArray(nested)) {
          return nested;
        }
      }
    }

    return [];
  }

  //------------------------------
  private compareTestcases(
    contents: TestcaseContent[],
    requiredItems: TestcaseItem[],
  ): { missing: TestcaseItem[]; extra: TestcaseContent[] } {
    const contentItemIds = new Set(contents.map((c) => c.testcaseItemId));

    const missing = requiredItems.filter(
      (item) => !contentItemIds.has(item.id),
    );

    const requiredIds = new Set(requiredItems.map((i) => i.id));
    const extra = contents.filter(
      (c) => c.testcaseItemId && !requiredIds.has(c.testcaseItemId),
    );

    return { missing, extra };
  }

  //------------------------------
  private formatJalaliDateTime(date: Date, timeZone = 'Asia/Tehran'): string {
    const tehranDate = formatInTimeZone(date, timeZone, 'yyyy-MM-dd HH:mm');

    const [gregorianDate, time] = tehranDate.split(' ');
    const [year, month, day] = gregorianDate.split('-').map(Number);

    const { jy, jm, jd } = toJalaali(year, month, day);

    return `${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')} ${time}`;
  }
}
