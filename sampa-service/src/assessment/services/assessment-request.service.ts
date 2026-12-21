import { applicantData, assetData, layerNames, requestLayerNames } from '../helpers/notification-data';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { formatInTimeZone } from 'date-fns-tz';
import * as ExcelJS from 'exceljs';
import { toJalaali } from 'jalaali-js';
import { I18nService } from 'nestjs-i18n';
import { ActionLogRepository } from 'src/action-log/repositories/action-log.repository';
import { ActionLogBufferService } from 'src/action-log/services/action-log-buffer.service';
import { ChangelogConfigFactory } from 'src/action-log/services/change-log-configs';
import { GenericChangelogService } from 'src/action-log/services/generic-change-log.service';
import { Action } from 'src/action/entities/action.entity';
import { ActionRepository } from 'src/action/repositories/action.repository';
import { AssetToAudit } from 'src/asset/entities/asset-to-audit.entity';
import { AssetService } from 'src/asset/services/asset-to-audit.service';
import { LayerStates, RequestStates } from 'src/common/enums';
import { ActionLogStatusEnum } from 'src/common/enums/action-log.enum';
import { ActionEnum } from 'src/common/enums/action.enum';
import { ExportFormatEnum } from 'src/common/enums/export-format.enum';
import { ProcessEnum } from 'src/common/enums/process.enum';
import { ContentStatus } from 'src/common/enums/test-case-content-status.enum';
import { ContentCriticality } from 'src/common/enums/test-case-criticality.enum';
import httpClient from 'src/common/helpers/http-client';
import { userMapperLevel2 } from 'src/common/helpers/user-mapper-level-2';
import { GetCartableDto } from 'src/common/pagination-dto/get-cartable.dto';
import { actionTranslations } from 'src/common/types';
import { Dotenv } from 'src/config/dotenv';
import { Environment } from 'src/environment/entities/environment.entity';
import { EnvironmentRepository } from 'src/environment/repositories/environment.repository';
import { EnvironmentService } from 'src/environment/services/environment.service';
import { GroupMembership } from 'src/group-membership/entities/group-membership.entity';
import { GroupMembershipRepository } from 'src/group-membership/repositories/group-membership.repository';
import { Member } from 'src/member/entities/member.entity';
import { MemberRepository } from 'src/member/repositories/member.repository';
import {
  NotificationEvent,
  NotificationService,
} from 'src/notification/notification.service';
import { ProcessRepository } from 'src/process/repositories/process.repository';
import { RequestComment } from 'src/request-comment/entities/request-comment.entity';
import { RequestCommentRepository } from 'src/request-comment/repositories/request-comment.repository';
import { RequestCommentService } from 'src/request-comment/services/request-comment.service';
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
import { StatesService } from 'src/states/services/states.service';
import {
  filterTestcaseContents,
  getVisibleTestcaseTypes,
} from 'src/test-case/helpers/testcase-access';
import { Vault } from 'src/vault/vault';
import {
  DataSource,
  DeepPartial,
  FindOneOptions,
  FindOptionsWhere,
  In,
  Not,
  QueryRunner,
} from 'typeorm';
import { AssessmentReportFilterWithoutPaginateDto } from '../dto/input/assessment-report-filter-without-paginate.dto';
import { AssessmentReportFilterDto } from '../dto/input/assessment-report-filter.dto';
import { CancelRequestDto } from '../dto/input/cancel-request.dto';
import { CreateAssessmentRequestForDataMigrationDto } from '../dto/input/create-assessment-request-data-migration.dto';
import { CreateAssessmentRequestDto } from '../dto/input/create-assessment-request.dto';
import { FindAllAssessmentQueryDto } from '../dto/input/find-all-assessment-request-query.dto';
import { FindOneAssessmentQueryDto } from '../dto/input/find-one-assessment-request-query.dto';
import { GetAssetsSearchDto } from '../dto/input/get-assets-search.dto';
import { RequestClosureDto } from '../dto/input/request-closure.dto';
import { UpdateRequestStatusByActionDto } from '../dto/input/update-request-status-by-action.dto';
import { UpdateRequestDto } from '../dto/input/update-request.dto';
import { AssessmentLayer } from '../entities/assessment-layer.entity';
import { AssessmentRequest } from '../entities/assessment-request.entity';
import { AssessmentTeam } from '../entities/assessment-team.entity';
import { AssessmentType } from '../entities/assessment-type.entity';
import {
  buildMemberOrgLookup,
  extractNormalizedUsernames,
  IdpEmployee,
} from '../helpers/idp-employee-org.helper';
import { selectRequestAssetLead } from '../helpers/request-asset-group.helper';
import {
  getRequestEditAccess,
  requestModifyAction,
} from '../helpers/request-edit-access.helper';
import {
  getVisibleVulnerabilityLayerIds,
  withVulnerabilityStatusVisibility,
} from '../helpers/vulnerability-status-access.helper';
import { AssessmentLayerRepository } from '../repositories/assessment-layer.repository';
import { AssessmentRequestRepository } from '../repositories/assessment-request.repository';
import { AssessmentTypeRepository } from '../repositories/assessment-type.repository';

@Injectable()
export class AssessmentRequestService {
  constructor(
    private readonly assessmentRequestRepository: AssessmentRequestRepository,
    private readonly environmentRepository: EnvironmentRepository,
    private readonly environmentService: EnvironmentService,
    private readonly assetService: AssetService,
    private readonly assessmentTypeRepository: AssessmentTypeRepository,
    private readonly assessmentLayerRepository: AssessmentLayerRepository,
    private readonly actionRepository: ActionRepository,
    private readonly stateTransitionRepository: StateTransitionRepository,
    private readonly processRepository: ProcessRepository,
    private readonly groupMembershipRepository: GroupMembershipRepository,
    private readonly memberRepository: MemberRepository,
    private readonly statesRepository: StatesRepository,
    private readonly stateTransitionService: StateTransitionService,
    private readonly requestSpecItemRepository: RequestSpecItemRepository,
    private readonly requestCommentRepository: RequestCommentRepository,
    private readonly requestCommentService: RequestCommentService,
    private readonly stateService: StatesService,
    private readonly i18nService: I18nService,
    private readonly dataSource: DataSource,
    private readonly actionLogBufferService: ActionLogBufferService,
    private readonly configFactory: ChangelogConfigFactory,
    private readonly changelogService: GenericChangelogService,
    private readonly actionLogRepository: ActionLogRepository,
    private readonly notificationService: NotificationService,
  ) {}

  //------------------------------
  async create(
    data: DeepPartial<AssessmentRequest>,
  ): Promise<AssessmentRequest> {
    return this.assessmentRequestRepository.save(data);
  }

  //------------------------------
  async findOne(
    data: FindOneOptions<AssessmentRequest>,
  ): Promise<AssessmentRequest | null> {
    return this.assessmentRequestRepository.findOne(data);
  }

  //------------------------------
  async findAll() {
    return this.assessmentRequestRepository.findAll();
  }

  //------------------------------
  async update(
    data: FindOptionsWhere<AssessmentRequest>,
    updateAssessmentRequest: Partial<AssessmentRequest>,
  ) {
    return this.assessmentRequestRepository.update(
      data,
      updateAssessmentRequest,
    );
  }

  //------------------------------
  async remove(data: FindOptionsWhere<AssessmentRequest>) {
    return this.assessmentRequestRepository.findAndDelete(data);
  }

  //------------------------------
  async findAllPagination(skip: number, take: number) {
    return this.assessmentRequestRepository.findAllPagination(skip, take, {
      order: { createdAt: 'DESC' },
    });
  }

  //------------------------------
  async createAssessmentRequest(
    dto: CreateAssessmentRequestDto,
    member: Member,
    memberRoles: Role[],
  ) {
    const { assetReferenceId, assessmentTypeIds, assetToAuditBaseline } = dto;

    const environment = await this.environmentRepository.findOne({
      where: { id: dto.environmentId },
    });
    if (!environment) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
          args: { property: 'environment' },
        }),
      );
    }

    const assetToAudit = await this.assetService.findOne({
      where: { referenceId: assetReferenceId, baseline: assetToAuditBaseline },
      relations: { assetType: true },
    });

    if (!assetToAudit) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
          args: { property: 'assetToAudit' },
        }),
      );
    }

    if (!assetToAudit.assetType) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR__NOT_FOUND_ASSET_TYPE_FOR_ASSET'),
      );
    }

    const assessmentTypes = await Promise.all(
      assessmentTypeIds.map(async (id) => {
        const type = await this.assessmentTypeRepository.findOne({
          where: { id },
        });
        if (!type) {
          throw new BadRequestException(
            this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
              args: { property: 'AssessmentType' },
            }),
          );
        }
        return type;
      }),
    );

    const requestData = {
      asset: assetToAudit,
      info: dto.info,
    };

    const state = await this.statesRepository.findOne({
      where: {
        name:
          dto.type === RequestStates.Draft
            ? RequestStates.Draft
            : RequestStates.Submitted,
        process: { name: ProcessEnum.AssessmentRequest },
      },
    });
    if (!state) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
          args: { property: 'state' },
        }),
      );
    }

    let ciso: Member;
    try {
      ciso = await this.memberRepository.findCiso();
    } catch {
      throw new InternalServerErrorException(
        this.i18nService.t('messages.NO_CISO'),
      );
    }

    const applicantGroups = await this.groupMembershipRepository.findAll({
      where: [
        { isMember: true, userId: member.id },
        ...(memberRoles.some((role) => role.name === 'applicant manager')
          ? [{ isLead: true, userId: member.id }]
          : []),
      ],
    });

    const applicantManager = await this.groupMembershipRepository.findOne({
      where: {
        isLead: true,
        group: {
          id: In(
            applicantGroups.map((applicantGroup) => applicantGroup.groupId),
          ),
          assetId: requestData.asset.id,
        },
      },
    });

    if (!applicantManager) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
          args: { property: 'applicantManager' },
        }),
      );
    }

    const createdRequest =
      await this.assessmentRequestRepository.createAssessmentRequest({
        ...requestData,
        environmentId: environment.id,
        stateId: state.id,
        applicantId: member.id,
        applicantManagerId: applicantManager.userId,
        groupId: applicantManager.groupId,
        assetToAuditBaseline: assetToAuditBaseline,
        cisoId: ciso.id,
        code: assetToAudit.assetType.code,
      });

    const createdLayers = await Promise.all(
      assessmentTypes.map(async (type) => {
        const state = await this.statesRepository.findOne({
          where: {
            name: LayerStates.Initiated,
            process: { name: ProcessEnum.AssessmentLayer },
          },
        });
        if (!state) {
          throw new BadRequestException(
            this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
              args: { property: 'state' },
            }),
          );
        }

        const layerData = {
          stateId: state.id,
          assessmentRequest: createdRequest,
          assessmentTypeId: type.id,
        };
        return await this.assessmentRequestRepository.createAssessmentLayer(
          layerData,
        );
      }),
    );

    const initialAction =
      dto.type === 'draft'
        ? ActionEnum.InitiatedSave
        : ActionEnum.InitiatedRegister;

    if (initialAction === ActionEnum.InitiatedRegister) {
      if (!this.notificationService.isEnabled()) {
        return;
      }

      const eventType =
        await this.notificationService.getEventType<NotificationEvent>({
          code: 'ASSESSMENT_REQUEST_SUBMITTED',
          skip: 0,
          take: 10,
        });

      const notificationEvent = eventType.data;

      if (!notificationEvent?.id) {
        throw new BadRequestException(
          'Assessment request submitted notification event type was not found',
        );
      }

      const applicantManager = await this.memberRepository.findOne({
        where: {
          id: createdRequest.applicantManagerId,
        },
        select: {
          id: true,
          username: true,
        },
      });

      if (!applicantManager?.username) {
        throw new InternalServerErrorException(
          'Applicant Manager username was not found',
        );
      }

      const submissionDateTime = new Date().toISOString();

      const applicantName =
        `${member.firstName ?? ''} ${member.lastName ?? ''}`.trim();

      // const applicantManagerEmail = `${applicantManager.username}@isc.co.ir`;
      const requestUrl = Dotenv.instance.env.CARTABLE_URL;
      const applicantManagerEmail = `k_hayrapetian@isc.co.ir`;

      await this.notificationService.sendNotification({
        sourceId: createdRequest.id,
        eventTypeId: notificationEvent.id,
        identifier: createdRequest.id,
        data: {
          Email: {
            To: [applicantManagerEmail],
          },
          Template_Data: {
            RequestNumber: createdRequest.requestNumber,
            AssetName: assetToAudit.title,
            AssetBaseline: assetToAuditBaseline,
            AssessmentLayers: layerNames(assessmentTypes),
            Applicant: { OrganizationUnit: member.departmentName ?? '' },
            ApplicantName: applicantName,
            SubmissionDateTime: this.formatJalaliDateTime(new Date()),
            RequestUrl: requestUrl,
          },
        },
        scheduledAt: submissionDateTime,
        maxRetryCount: 3,
      });
    }

    await this.flushRequestStateActionLog({
      action: initialAction,
      member,
      memberRoles,
      assessmentRequestId: createdRequest.id,
      currentStateId: null,
      nextStateId: createdRequest.stateId,
    });

    await this.flushManyLayerStateActionLogs({
      action: initialAction,
      member,
      memberRoles,
      assessmentRequestId: createdRequest.id,
      layers: createdLayers,
      nextLayerStateId: createdLayers[0]?.stateId ?? null,
    });

    return {
      assessmentRequest: createdRequest,
      assessmentLayers: createdLayers,
    };
  }

  //------------------------------
  async createAssessmentRequestForDataMigration(
    dto: CreateAssessmentRequestForDataMigrationDto,
  ) {
    try {
      const {
        assetReferenceId,
        assessmentTypeIds,
        assetToAuditBaseline,
        groupId,
        legacyId,
        requestState,
        layerState,
        requestNumber,
      } = dto;

      const environment = await this.environmentRepository.findOne({
        where: { id: dto.environmentId },
      });

      if (!environment) {
        throw new BadRequestException(
          this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
            args: { property: 'environment' },
          }),
        );
      }

      const assetToAudit = await this.assetService.findOne({
        where: {
          referenceId: assetReferenceId,
          baseline: assetToAuditBaseline,
        },
        relations: { assetType: true },
      });

      if (!assetToAudit) {
        throw new BadRequestException(
          this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
            args: { property: 'assetToAudit' },
          }),
        );
      }

      if (!assetToAudit.assetType) {
        throw new BadRequestException(
          this.i18nService.t('messages.ERROR__NOT_FOUND_ASSET_TYPE_FOR_ASSET'),
        );
      }

      const assessmentTypes = await Promise.all(
        assessmentTypeIds.map(async (id) => {
          const type = await this.assessmentTypeRepository.findOne({
            where: { id },
          });

          if (!type) {
            throw new BadRequestException(
              this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
                args: { property: 'AssessmentType' },
              }),
            );
          }

          return type;
        }),
      );

      const requestData = {
        asset: assetToAudit,
        info: dto.info,
      };

      const state = await this.statesRepository.findOne({
        where: {
          name: requestState,
          process: { name: ProcessEnum.AssessmentRequest },
        },
      });

      if (!state) {
        throw new BadRequestException(
          this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
            args: { property: 'state' },
          }),
        );
      }

      let ciso: Member;

      try {
        ciso = await this.memberRepository.findCiso();
      } catch (error) {
        console.error('[ASSESSMENT ERROR] Failed to find CISO:', error);
        throw new InternalServerErrorException(
          this.i18nService.t('messages.NO_CISO'),
        );
      }

      const applicantGroups = await this.groupMembershipRepository.findAll({
        where: {
          isMember: true,
          groupId,
        },
      });

      if (!applicantGroups || applicantGroups.length === 0) {
        throw new BadRequestException(
          `No applicant membership found for groupId=${groupId}. ` +
            'Expected a membership with isMember=true.',
        );
      }

      const applicantManager = await this.groupMembershipRepository.findOne({
        where: {
          isLead: true,
          groupId,
        },
      });

      if (!applicantManager) {
        const allGroupMemberships =
          await this.groupMembershipRepository.findAll({
            where: { groupId },
          });

        throw new BadRequestException(
          `No lead membership found for groupId=${groupId}. ` +
            'Expected a membership with isLead=true.',
        );
      }

      if (!applicantManager.userId) {
        throw new BadRequestException(
          `Lead membership for groupId=${groupId} has no userId.`,
        );
      }

      const createdAt = this.parseMigrationDate(dto.createdAt);

      const assessmentRequestPayload = {
        ...requestData,
        environmentId: environment.id,
        stateId: state.id,
        legacyId,
        applicantId: applicantGroups[0].userId,
        applicantManagerId: applicantManager.userId,
        groupId: applicantManager.groupId,
        assetToAuditBaseline,
        cisoId: ciso.id,
        requestNumber,
        code: assetToAudit.assetType.code,
        createdAt,
      };

      const createdRequest =
        await this.assessmentRequestRepository.createAssessmentRequestForDataMigration(
          assessmentRequestPayload,
        );

      const createdLayers = await Promise.all(
        assessmentTypes.map(async (type) => {
          const layerStateRecord = await this.statesRepository.findOne({
            where: {
              name: layerState,
              process: { name: ProcessEnum.AssessmentLayer },
            },
          });

          if (!layerStateRecord) {
            throw new BadRequestException(
              this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
                args: { property: 'state' },
              }),
            );
          }

          const layerData = {
            stateId: layerStateRecord.id,
            assessmentRequest: createdRequest,
            assessmentTypeId: type.id,
            criticalVulnerabilitiesCount: dto.criticalVulnerabilitiesCount,
            highVulnerabilitiesCount: dto.highVulnerabilitiesCount,
            mediumVulnerabilitiesCount: dto.mediumVulnerabilitiesCount,
            lowVulnerabilitiesCount: dto.lowVulnerabilitiesCount,
            iterationCount: dto.iterationCount,
            createdAt,
          };

          const createdLayer =
            await this.assessmentRequestRepository.createAssessmentLayerForDataMigration(
              layerData,
            );

          return createdLayer;
        }),
      );

      return {
        assessmentRequest: createdRequest,
        assessmentLayers: createdLayers,
      };
    } catch (error) {
      throw error;
    }
  }

  //------------------------------
  async updateAssessmentRequestStatusByActionMyTeam(
    requestId: string,
    data: UpdateRequestStatusByActionDto,
    member: Member,
    memberRoles: Role[],
  ) {
    const request =
      await this.assessmentRequestRepository.getRequestIfUserHasAccessToChangeIt(
        requestId,
        member,
        memberRoles,
        ['asset', 'applicant', 'assessmentLayers.assessmentType'],
      );

    if (!request) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
          args: { property: 'request' },
        }),
      );
    }
    const currentStateId = request?.stateId;

    const process = await this.processRepository.findOne({
      where: {
        name: ProcessEnum.AssessmentRequest,
      },
    });
    if (!process) {
      throw new InternalServerErrorException(
        `process not found: ${ProcessEnum.AssessmentRequest}`,
      );
    }
    const action = await this.actionRepository.findOne({
      where: {
        name: data.action,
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

    const stateTransition = await this.stateTransitionService.getNextStatus({
      processId: process.id,
      actionId: action.id,
      currentStateId: request.stateId,
    });

    // Adding comment for the request
    if (data.comment) {
      const user = await this.memberRepository.findOne({
        where: { id: member.id },
        relations: { roles: true },
      });

      let roleId: string | undefined;
      if (data.action === ActionEnum.ApprovedAccept) {
        roleId = user!.roles!.find((role) => role.name === 'ciso')?.id;
      } else if (data.action === ActionEnum.SubmittedApprove) {
        roleId = user!.roles!.find(
          (role) => role.name === 'applicant manager',
        )?.id;
      } else {
        roleId = user!.roles!.find((role) => role.name === 'applicant')?.id;
      }
      const reqComment = new RequestComment({
        requestId,
        comment: data.comment,
        memberId: member.id,
        roleId,
      });
      await this.requestCommentRepository.save(reqComment);
    }
    // Adding comment for the request

    await this.assessmentRequestRepository.update(
      { id: requestId },
      { stateId: stateTransition.id },
    );

    // await this.assessmentLayerRepository.update(
    //   { assessmentRequestId: requestId },
    //   { stateId: stateTransition.id },
    // );

    await this.flushRequestStateActionLog({
      action: data.action,
      member,
      memberRoles,
      assessmentRequestId: request.id,
      currentStateId,
      nextStateId: stateTransition.id,
    });

    if (data.action === ActionEnum.DraftRegister) {
      await this.sendDraftRegisterNotification(request);
    }
    if (data.action === ActionEnum.SubmittedApprove) {
      await this.sendSubmittedApproveNotification(request);
    }
    if (data.action === ActionEnum.SubmittedDecline) {
      await this.sendSubmittedDeclineNotification(request, member);
    }

    return true;
  }

  //------------------------------
  // async provideSpecs(requestId: string, member: Member, memberRoles: Role[]) {
  //   const request =
  //     await this.assessmentRequestRepository.getRequestIfUserHasAccessToChangeIt(
  //       requestId,
  //       member,
  //       memberRoles,
  //       [
  //         'asset',
  //         'requestSpecContents',
  //         'environment',
  //         'assessmentLayers.assessmentType',
  //         'assessmentLayers.state',
  //       ],
  //     );

  //   if (!request) {
  //     throw new BadRequestException(
  //       this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
  //         args: { property: 'request' },
  //       }),
  //     );
  //   }

  //   const requestCurrentStateId = request.stateId;

  //   const allSpecItems = await this.requestSpecItemRepository.findAll({
  //     where: {
  //       assessmentType: request.assessmentLayers?.length
  //         ? { id: In(request.assessmentLayers.map((l) => l.assessmentTypeId)) }
  //         : undefined,
  //       environments: { id: request.environmentId },
  //       assetTypeId: request.asset?.assetTypeId,
  //     },
  //     relations: { assessmentType: true },
  //   });

  //   if (
  //     !request.requestSpecContents ||
  //     allSpecItems.length !== request.requestSpecContents.length
  //   ) {
  //     throw new BadRequestException(
  //       this.i18nService.t('messages.ERROR_SPECS_NOT_FILLED_COMPLETELY'),
  //     );
  //   }

  //   const { process, action } = await this.getProcessAndAction(
  //     ProcessEnum.AssessmentLayer,
  //     ActionEnum.PendingLayerSpecsSubmit,
  //   );

  //   const queryRunner = this.dataSource.createQueryRunner();
  //   await queryRunner.connect();
  //   await queryRunner.startTransaction();

  //   try {
  //     let anyLayerUpdated = false;
  //     let expectedState: State | null = null;
  //     for (const layer of request.assessmentLayers!) {
  //       if (layer.state) {
  //         if (layer.state.name !== 'pendingLayerSpecs') continue;
  //         const stateTransition =
  //           await this.stateTransitionService.getNextStatus({
  //             processId: process.id,
  //             actionId: action.id,
  //             currentStateId: layer.stateId,
  //           });

  //         await queryRunner.manager.update(
  //           AssessmentLayer,
  //           { id: layer.id },
  //           { stateId: stateTransition.id },
  //         );

  //         await this.flushLayerStateActionLog({
  //           action: ActionEnum.PendingLayerSpecsSubmit,
  //           member,
  //           memberRoles,
  //           assessmentRequestId: request.id,
  //           assessmentLayerId: layer.id,
  //           layerCurrentStateId: layer.stateId,
  //           layerNextStateId: stateTransition.id,
  //           requestCurrentStateId: requestCurrentStateId,
  //           requestNextStateId: requestCurrentStateId,
  //         });

  //         anyLayerUpdated = true;
  //       }

  //       if (!anyLayerUpdated) {
  //         throw new BadRequestException(
  //           'No layers are in "pendingLayerSpecs" state. Cannot submit specs.',
  //         );
  //       }

  //       expectedState = await this.stateService.findOne({
  //         where: {
  //           name: 'layerSpecPreEvaluation',
  //           processId: process.id,
  //         },
  //       });
  //     }

  //     if (!expectedState) {
  //       throw new InternalServerErrorException('Target layer state not found');
  //     }

  //     const requestNextState = await this.updateRequestIfAllLayersAccepted(
  //       queryRunner,
  //       request.id,
  //       expectedState.id,
  //       ActionEnum.AwaitingSpecsProvideSpecs,
  //       [
  //         ActionEnum.LayerSpecPreEvaluationAccept,
  //         ActionEnum.LayerSpecOnboardingAccept,
  //         ActionEnum.PendingLayerTestcasesSubmit,
  //         ActionEnum.LayerAssessmentCompletedAccept,
  //       ],
  //     );
  //     await queryRunner.commitTransaction();

  //     if (requestNextState) {
  //       await this.flushRequestStateActionLog({
  //         action: ActionEnum.AwaitingSpecsProvideSpecs,
  //         member,
  //         memberRoles,
  //         assessmentRequestId: request.id,
  //         currentStateId: requestCurrentStateId,
  //         nextStateId: requestNextState,
  //       });
  //     }
  //     return true;
  //   } catch (error) {
  //     await queryRunner.rollbackTransaction();
  //     throw error;
  //   } finally {
  //     await queryRunner.release();
  //   }
  // }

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
    assessmentRequestId: string,
    expectedStateId: string,
    targetActionName: string,
    nextActions?: ActionEnum[],
  ) {
    const layers = await queryRunner.manager.find(AssessmentLayer, {
      where: { assessmentRequestId },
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

    const allAccepted = layers.every((layer: any) =>
      expectedStateIds.includes(layer.stateId),
    );

    if (allAccepted) {
      const [process, currentAssessmentRequest] = await Promise.all([
        this.processRepository.findOne({
          where: { name: ProcessEnum.AssessmentRequest },
        }),
        queryRunner.manager.findOne(AssessmentRequest, {
          where: { id: assessmentRequestId },
          select: { stateId: true },
        }),
      ]);

      if (!process) {
        throw new InternalServerErrorException(
          `Process not found: ${ProcessEnum.AssessmentRequest}`,
        );
      }

      if (!currentAssessmentRequest) {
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
        currentStateId: currentAssessmentRequest.stateId,
      });

      await queryRunner.manager.update(
        AssessmentRequest,
        { id: assessmentRequestId },
        { stateId: nextRequestState.id },
      );

      return nextRequestState.id;
    } else {
      return undefined;
    }
  }

  //------------------------------
  async updateAssessmentRequestStatusByAction(
    requestId: string,
    data: UpdateRequestStatusByActionDto,
    member: Member,
    memberRoles: Role[],
  ) {
    const request = await this.assessmentRequestRepository.findOne({
      where: { id: requestId },
      relations: {
        applicant: true,
        applicantManager: true,
        asset: true,
        assessmentLayers: { assessmentType: true },
      },
    });

    if (data.action === ActionEnum.OnboardingFinalizeSpecs) {
      throw new ForbiddenException();
    }

    if (!request) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
          args: { property: 'request' },
        }),
      );
    }

    const process = await this.processRepository.findOne({
      where: {
        name: ProcessEnum.AssessmentRequest,
      },
    });

    if (!process) {
      throw new InternalServerErrorException(
        `process not found: ${ProcessEnum.AssessmentRequest}`,
      );
    }

    const action = await this.actionRepository.findOne({
      where: {
        name: data.action,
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

    const stateTransition = await this.stateTransitionService.getNextStatus({
      processId: process.id,
      actionId: action.id,
      currentStateId: request.stateId,
    });

    await this.assessmentRequestRepository.update(
      { id: requestId },
      { stateId: stateTransition.id },
    );

    if (data.action === ActionEnum.ApprovedAccept) {
      const process = await this.processRepository.findOne({
        where: {
          name: ProcessEnum.AssessmentLayer,
        },
      });

      if (!process) {
        throw new InternalServerErrorException(
          `process not found: ${ProcessEnum.AssessmentLayer}`,
        );
      }

      const action = await this.actionRepository.findOne({
        where: {
          name: ActionEnum.InitiatedRegister,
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

      const layers = await this.assessmentLayerRepository.find({
        assessmentRequestId: request.id,
      });

      if (layers.length === 0) {
        throw new BadRequestException(
          this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
            args: { property: 'layers' },
          }),
        );
      }

      const stateTransition = await this.stateTransitionService.getNextStatus({
        processId: process.id,
        actionId: action.id,
        currentStateId: layers[0].stateId,
      });

      if (stateTransition) {
        await this.assessmentLayerRepository.updateManyStateByAssessmentRequestId(
          requestId,
          { stateId: stateTransition.id },
        );
      }

      await this.flushManyLayerStateActionLogs({
        action: data.action,
        member,
        memberRoles,
        assessmentRequestId: request.id,
        layers,
        nextLayerStateId: stateTransition.id,
      });
    }

    if (data.action === ActionEnum.StatusReportedFinalize) {
      const process = await this.processRepository.findOne({
        where: {
          name: ProcessEnum.AssessmentLayer,
        },
      });

      if (!process) {
        throw new InternalServerErrorException(
          `process not found: ${ProcessEnum.AssessmentLayer}`,
        );
      }

      const action = await this.actionRepository.findOne({
        where: {
          name: ActionEnum.LayerAssessmentReviewAccept,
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

      const layers = await this.assessmentLayerRepository.find({
        assessmentRequestId: request.id,
      });

      if (layers.length === 0) {
        throw new BadRequestException(
          this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
            args: { property: 'layers' },
          }),
        );
      }

      const stateTransition = await this.stateTransitionService.getNextStatus({
        processId: process.id,
        actionId: action.id,
        currentStateId: layers[0].stateId,
      });

      if (stateTransition) {
        await this.assessmentLayerRepository.updateManyStateByAssessmentRequestId(
          requestId,
          { stateId: stateTransition.id },
        );
      }

      await this.flushManyLayerStateActionLogs({
        action: data.action,
        member,
        memberRoles,
        assessmentRequestId: request.id,
        layers,
        nextLayerStateId: stateTransition.id,
      });
    }

    if (data.action === ActionEnum.LayerReportIssuedRemark) {
      const process = await this.processRepository.findOne({
        where: {
          name: ProcessEnum.AssessmentLayer,
        },
      });

      if (!process) {
        throw new InternalServerErrorException(
          `process not found: ${ProcessEnum.AssessmentLayer}`,
        );
      }

      const action = await this.actionRepository.findOne({
        where: {
          name: ActionEnum.LayerReportIssuedRemark,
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

      const layers = await this.assessmentLayerRepository.find({
        assessmentRequestId: request.id,
      });

      if (layers.length === 0) {
        throw new BadRequestException(
          this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
            args: { property: 'layers' },
          }),
        );
      }

      const stateTransition = await this.stateTransitionService.getNextStatus({
        processId: process.id,
        actionId: action.id,
        currentStateId: layers[0].stateId,
      });

      if (stateTransition) {
        await this.assessmentLayerRepository.updateManyStateByAssessmentRequestId(
          requestId,
          { stateId: stateTransition.id },
        );
      }

      await this.flushManyLayerStateActionLogs({
        action: data.action,
        member,
        memberRoles,
        assessmentRequestId: request.id,
        layers,
        nextLayerStateId: stateTransition.id,
      });
    }

    if (data.action === ActionEnum.StatusReportedNeedChanges) {
      const process = await this.processRepository.findOne({
        where: {
          name: ProcessEnum.AssessmentLayer,
        },
      });

      if (!process) {
        throw new InternalServerErrorException(
          `process not found: ${ProcessEnum.AssessmentLayer}`,
        );
      }

      const action = await this.actionRepository.findOne({
        where: {
          name: ActionEnum.LayerAssessmentReviewNeedModifications,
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

      const layers = await this.assessmentLayerRepository.find({
        assessmentRequestId: request.id,
      });

      if (layers.length === 0) {
        throw new BadRequestException(
          this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
            args: { property: 'layers' },
          }),
        );
      }

      const stateTransition = await this.stateTransitionService.getNextStatus({
        processId: process.id,
        actionId: action.id,
        currentStateId: layers[0].stateId,
      });

      if (stateTransition) {
        await this.assessmentLayerRepository.updateManyStateByAssessmentRequestId(
          requestId,
          { stateId: stateTransition.id },
        );
      }

      await this.flushManyLayerStateActionLogs({
        action: data.action,
        member,
        memberRoles,
        assessmentRequestId: request.id,
        layers,
        nextLayerStateId: stateTransition.id,
      });
    }

    if (data.action === ActionEnum.LayerReportIssuedRefer) {
      const process = await this.processRepository.findOne({
        where: {
          name: ProcessEnum.AssessmentLayer,
        },
      });

      if (!process) {
        throw new InternalServerErrorException(
          `process not found: ${ProcessEnum.AssessmentLayer}`,
        );
      }

      const action = await this.actionRepository.findOne({
        where: {
          name: ActionEnum.LayerReportIssuedRefer,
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

      const layers = await this.assessmentLayerRepository.find({
        assessmentRequestId: request.id,
      });

      if (layers.length === 0) {
        throw new BadRequestException(
          this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
            args: { property: 'layers' },
          }),
        );
      }

      const stateTransition = await this.stateTransitionService.getNextStatus({
        processId: process.id,
        actionId: action.id,
        currentStateId: layers[0].stateId,
      });

      if (stateTransition) {
        await this.assessmentLayerRepository.updateManyStateByAssessmentRequestId(
          requestId,
          { stateId: stateTransition.id },
        );
      }

      await this.flushManyLayerStateActionLogs({
        action: data.action,
        member,
        memberRoles,
        assessmentRequestId: request.id,
        layers,
        nextLayerStateId: stateTransition.id,
      });
    }

    if (data.action === ActionEnum.RemediateLayerVulnerabilitiesDecline) {
      const process = await this.processRepository.findOne({
        where: {
          name: ProcessEnum.AssessmentLayer,
        },
      });

      if (!process) {
        throw new InternalServerErrorException(
          `process not found: ${ProcessEnum.AssessmentLayer}`,
        );
      }
      const action = await this.actionRepository.findOne({
        where: {
          name: ActionEnum.RemediateLayerVulnerabilitiesDecline,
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

      const layers = await this.assessmentLayerRepository.find({
        assessmentRequestId: request.id,
      });

      if (layers.length === 0) {
        throw new BadRequestException(
          this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
            args: { property: 'layers' },
          }),
        );
      }

      const stateTransition = await this.stateTransitionService.getNextStatus({
        processId: process.id,
        actionId: action.id,
        currentStateId: layers[0].stateId,
      });

      if (stateTransition) {
        await this.assessmentLayerRepository.updateManyStateByAssessmentRequestId(
          requestId,
          { stateId: stateTransition.id },
        );
      }

      await this.flushManyLayerStateActionLogs({
        action: data.action,
        member,
        memberRoles,
        assessmentRequestId: request.id,
        layers,
        nextLayerStateId: stateTransition.id,
      });
    }

    if (data.action === ActionEnum.RemediateLayerVulnerabilitiesFinalize) {
      const process = await this.processRepository.findOne({
        where: {
          name: ProcessEnum.AssessmentLayer,
        },
      });

      if (!process) {
        throw new InternalServerErrorException(
          `process not found: ${ProcessEnum.AssessmentLayer}`,
        );
      }

      const action = await this.actionRepository.findOne({
        where: {
          name: ActionEnum.RemediateLayerVulnerabilitiesFinalize,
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

      const layers = await this.assessmentLayerRepository.find({
        assessmentRequestId: request.id,
      });

      if (layers.length === 0) {
        throw new BadRequestException(
          this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
            args: { property: 'layers' },
          }),
        );
      }

      const stateTransition = await this.stateTransitionService.getNextStatus({
        processId: process.id,
        actionId: action.id,
        currentStateId: layers[0].stateId,
      });

      if (stateTransition) {
        await this.assessmentLayerRepository.updateManyStateByAssessmentRequestId(
          requestId,
          { stateId: stateTransition.id },
        );
      }

      await this.flushManyLayerStateActionLogs({
        action: data.action,
        member,
        memberRoles,
        assessmentRequestId: request.id,
        layers,
        nextLayerStateId: stateTransition.id,
      });
    }

    if (data.action === ActionEnum.ReviewLayerRemediatesReject) {
      const process = await this.processRepository.findOne({
        where: {
          name: ProcessEnum.AssessmentLayer,
        },
      });

      if (!process) {
        throw new InternalServerErrorException(
          `process not found: ${ProcessEnum.AssessmentLayer}`,
        );
      }

      const action = await this.actionRepository.findOne({
        where: {
          name: ActionEnum.RemediateLayerVulnerabilitiesDecline,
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

      const layers = await this.assessmentLayerRepository.find({
        assessmentRequestId: request.id,
      });

      if (layers.length === 0) {
        throw new BadRequestException(
          this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
            args: { property: 'layers' },
          }),
        );
      }

      const stateTransition = await this.stateTransitionService.getNextStatus({
        processId: process.id,
        actionId: action.id,
        currentStateId: layers[0].stateId,
      });

      if (stateTransition) {
        await this.assessmentLayerRepository.updateManyStateByAssessmentRequestId(
          requestId,
          { stateId: stateTransition.id },
        );
      }

      await this.flushManyLayerStateActionLogs({
        action: data.action,
        member,
        memberRoles,
        assessmentRequestId: request.id,
        layers,
        nextLayerStateId: stateTransition.id,
      });
    }

    if (data.action === ActionEnum.ReviewLayerRemediatesApprove) {
      const process = await this.processRepository.findOne({
        where: {
          name: ProcessEnum.AssessmentLayer,
        },
      });

      if (!process) {
        throw new InternalServerErrorException(
          `process not found: ${ProcessEnum.AssessmentLayer}`,
        );
      }

      const action = await this.actionRepository.findOne({
        where: {
          name: ActionEnum.ReviewLayerRemediatesApprove,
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

      const layers = await this.assessmentLayerRepository.find({
        assessmentRequestId: request.id,
      });

      if (layers.length === 0) {
        throw new BadRequestException(
          this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
            args: { property: 'layers' },
          }),
        );
      }

      const stateTransition = await this.stateTransitionService.getNextStatus({
        processId: process.id,
        actionId: action.id,
        currentStateId: layers[0].stateId,
      });

      if (stateTransition) {
        await this.assessmentLayerRepository.updateManyStateByAssessmentRequestId(
          requestId,
          { stateId: stateTransition.id },
        );
      }

      await this.flushManyLayerStateActionLogs({
        action: data.action,
        member,
        memberRoles,
        assessmentRequestId: request.id,
        layers,
        nextLayerStateId: stateTransition.id,
      });
    }

    await this.flushRequestStateActionLog({
      action: data.action,
      member,
      memberRoles,
      assessmentRequestId: request.id,
      currentStateId: request.stateId,
      nextStateId: stateTransition.id,
    });

    if (data.action === ActionEnum.ApprovedDisapprove) {
      await this.sendSecurityDisapprovedNotification(request);
    }
    if (data.action === ActionEnum.ClosedReopen) {
      await this.sendReopenedNotification(request);
    }

    return true;
  }

  //------------------------------
  async getAssessmentReports(filters: AssessmentReportFilterDto) {
    const hasEmployeeFilter =
      !!filters.employeeId ||
      !!filters.departmentId ||
      !!filters.groupId ||
      !!filters.managementId;

    let employees: IdpEmployee[] = [];

    try {
      const IDP_SERVICE_INTERNAL_TOKEN = await Vault.instance.get(
        'IDP_SERVICE_INTERNAL_TOKEN',
        'share',
      );
      const IDP_SERVICE_URL = await Vault.instance.get('IDP_SERVICE_URL');

      const { data } = await httpClient.get(
        `${IDP_SERVICE_URL}/idp/api/v1/auth/get-all-employees-internal-without-paginate`,
        {
          params: hasEmployeeFilter
            ? {
                EmployeeId: filters.employeeId,
                VicePresidentId: filters.departmentId,
                GroupId: filters.groupId,
                ManagementId: filters.managementId,
                GetInternalUsers: true,
              }
            : { GetInternalUsers: true },
          headers: {
            'x-internal-communication-token': IDP_SERVICE_INTERNAL_TOKEN,
            accept: '*/*',
          },
        },
      );

      employees = Array.isArray(data?.data) ? (data.data as IdpEmployee[]) : [];
    } catch (error) {
      console.log(error.message);

      throw new InternalServerErrorException(
        'Failed to resolve applicant user IDs',
      );
    }

    const members = await this.memberRepository.findIdentitiesByUsernames(
      extractNormalizedUsernames(employees),
    );

    if (hasEmployeeFilter) {
      const applicantIds = members.map((member) => member.id);

      if (applicantIds.length === 0) {
        return {
          data: [],
          total: 0,
        };
      }

      filters.applicantIds = applicantIds;
    }

    const orgLookup = buildMemberOrgLookup(members, employees);

    const result =
      await this.assessmentRequestRepository.getAssessmentReports(filters);

    const allLayerIds: string[] = [];
    const allRequestIds: string[] = [];

    result.data.forEach((asset: any) => {
      asset.assessmentRequests?.forEach((req: any) => {
        if (req.id) {
          allRequestIds.push(req.id);
        }

        req.assessmentLayers?.forEach((layer: any) => {
          allLayerIds.push(layer.id);
        });
      });
    });

    const uniqueLayerIds = [...new Set(allLayerIds)];
    const uniqueRequestIds = [...new Set(allRequestIds)];

    const tcCountMap = new Map<string, number>();

    const remChmlMap = new Map<
      string,
      { blocker: number; high: number; medium: number; low: number }
    >();

    const latestActionMap = new Map<
      string,
      {
        action: string | null;
        createdAt: Date | null;
        side: string | null;
        actorFirstName: string | null;
        actorLastName: string | null;
      }
    >();

    const timelineMap = new Map<string, any[]>();
    const initiatedRegisterTimelineMap = new Map<string, any[]>();

    if (filters.withTimeline && uniqueRequestIds.length > 0) {
      const initiatedRegisterRows = await this.dataSource
        .createQueryBuilder()
        .select('log."assessmentRequestId"', 'requestId')
        .addSelect('log."createdAt"', 'createdAt')
        .addSelect('log.action', 'action')
        .addSelect('cs.name', 'currentStateName')
        .addSelect('cs."nameFa"', 'currentStateNameFa')
        .addSelect('cs.side', 'currentStateSide')
        .addSelect('ns.name', 'nextStateName')
        .addSelect('ns."nameFa"', 'nextStateNameFa')
        .addSelect('ns.side', 'nextStateSide')
        .addSelect('m."firstName"', 'actorFirstName')
        .addSelect('m."lastName"', 'actorLastName')
        .from('action_log', 'log')
        .leftJoin('state', 'cs', 'cs.id = log."assessmentLayerCurrentStateId"')
        .leftJoin('state', 'ns', 'ns.id = log."assessmentLayerNextStateId"')
        .leftJoin('member', 'm', 'm.id = log."userId"')
        .where('log."assessmentRequestId" IN (:...requestIds)', {
          requestIds: uniqueRequestIds,
        })
        .andWhere('log.action = :action', {
          action: ActionEnum.InitiatedRegister,
        })
        .andWhere('log."deletedAt" IS NULL')
        .orderBy('log."createdAt"', 'ASC')
        .getRawMany();

      for (const row of initiatedRegisterRows) {
        if (!row.requestId) {
          continue;
        }

        if (!initiatedRegisterTimelineMap.has(row.requestId)) {
          initiatedRegisterTimelineMap.set(row.requestId, []);
        }

        initiatedRegisterTimelineMap.get(row.requestId)!.push({
          createdAt: row.createdAt,
          action: row.action,
          currentState: {
            name: row.currentStateName,
            nameFa: row.currentStateNameFa,
            side: row.currentStateSide,
          },
          nextState: {
            name: row.nextStateName,
            nameFa: row.nextStateNameFa,
            side: row.nextStateSide,
          },
          actor: {
            firstName: row.actorFirstName,
            lastName: row.actorLastName,
          },
        });
      }
    }

    if (uniqueLayerIds.length > 0) {
      const layerRows = await this.dataSource
        .createQueryBuilder()
        .select('al.id', 'layerId')
        .addSelect(
          `al."criticalVulnerabilitiesCount"
       + al."highVulnerabilitiesCount"
       + al."mediumVulnerabilitiesCount"
       + al."lowVulnerabilitiesCount"
       + al."notApplicableCount"`,
          'totalTestCases',
        )
        .from('assessment_layer', 'al')
        .where('al.id IN (:...layerIds)', { layerIds: uniqueLayerIds })
        .getRawMany();

      for (const row of layerRows) {
        tcCountMap.set(row.layerId, Number(row.totalTestCases) || 0);
      }

      const remChmlRows: {
        layerId: string;
        previousCriticality: ContentCriticality;
        cnt: string | number;
      }[] = await this.dataSource.query(
        `
      WITH ranked_testcase_contents AS (
        SELECT
          al.id AS "layerId",
          tc."testcaseItemId" AS "testcaseItemId",
          tc.status AS "currentStatus",

          LAG(tc.criticality) OVER (
            PARTITION BY al.id, tc."testcaseItemId"
            ORDER BY tc."createdAt" ASC, tc.id ASC
          ) AS "previousCriticality",

          ROW_NUMBER() OVER (
            PARTITION BY al.id, tc."testcaseItemId"
            ORDER BY tc."createdAt" DESC, tc.id DESC
          ) AS rn

        FROM assessment_layer al

        INNER JOIN testcase_content tc
          ON tc."assessmentRequestId" = al."assessmentRequestId"
          AND tc."deletedAt" IS NULL

        INNER JOIN testcase_item ti
          ON ti.id = tc."testcaseItemId"

        INNER JOIN testcase_group tg
          ON tg.id = ti."testcaseGroupId"
          AND tg."assessmentTypeId" = al."assessmentTypeId"

        WHERE al.id = ANY($1)
          AND tc."testcaseItemId" IS NOT NULL
      )

      SELECT
        "layerId",
        "previousCriticality",
        COUNT(*)::int AS cnt

      FROM ranked_testcase_contents

      WHERE rn = 1
        AND "currentStatus" = $2
        AND "previousCriticality" IN ($3, $4, $5, $6)

      GROUP BY
        "layerId",
        "previousCriticality"
      `,
        [
          uniqueLayerIds,
          ContentStatus.Accepted,
          ContentCriticality.Blocker,
          ContentCriticality.High,
          ContentCriticality.Medium,
          ContentCriticality.Low,
        ],
      );

      for (const row of remChmlRows) {
        if (!remChmlMap.has(row.layerId)) {
          remChmlMap.set(row.layerId, {
            blocker: 0,
            high: 0,
            medium: 0,
            low: 0,
          });
        }

        const entry = remChmlMap.get(row.layerId)!;
        const count = Number(row.cnt) || 0;

        if (row.previousCriticality === ContentCriticality.Blocker) {
          entry.blocker += count;
        } else if (row.previousCriticality === ContentCriticality.High) {
          entry.high += count;
        } else if (row.previousCriticality === ContentCriticality.Medium) {
          entry.medium += count;
        } else if (row.previousCriticality === ContentCriticality.Low) {
          entry.low += count;
        }
      }

      const latestActionRows = await this.dataSource
        .createQueryBuilder()
        .select('log."assessmentLayerId"', 'layerId')
        .addSelect('log.action', 'action')
        .addSelect('log."createdAt"', 'createdAt')
        .addSelect('ns.side', 'side')
        .addSelect('m."firstName"', 'actorFirstName')
        .addSelect('m."lastName"', 'actorLastName')
        .from(
          (sub) =>
            sub
              .select('l2.*')
              .addSelect(
                'ROW_NUMBER() OVER (PARTITION BY l2."assessmentLayerId" ORDER BY l2."createdAt" DESC)',
                'rn',
              )
              .from('action_log', 'l2')
              .where('l2."assessmentLayerId" IN (:...layerIds)', {
                layerIds: uniqueLayerIds,
              })
              .andWhere('l2."deletedAt" IS NULL'),
          'log',
        )
        .leftJoin('state', 'ns', 'ns.id = log."assessmentLayerNextStateId"')
        .leftJoin('member', 'm', 'm.id = log."userId"')
        .where('log.rn = 1')
        .getRawMany();

      for (const row of latestActionRows) {
        latestActionMap.set(row.layerId, {
          action: row.action ?? null,
          createdAt: row.createdAt ? new Date(row.createdAt) : null,
          side: row.side ?? null,
          actorFirstName: row.actorFirstName ?? null,
          actorLastName: row.actorLastName ?? null,
        });
      }

      if (filters.withTimeline) {
        const timelineRows = await this.dataSource
          .createQueryBuilder()
          .select('log."assessmentLayerId"', 'layerId')
          .addSelect('log."createdAt"', 'createdAt')
          .addSelect('log.action', 'action')
          .addSelect('cs.name', 'currentStateName')
          .addSelect('cs."nameFa"', 'currentStateNameFa')
          .addSelect('cs.side', 'currentStateSide')
          .addSelect('ns.name', 'nextStateName')
          .addSelect('ns."nameFa"', 'nextStateNameFa')
          .addSelect('ns.side', 'nextStateSide')
          .addSelect('m."firstName"', 'actorFirstName')
          .addSelect('m."lastName"', 'actorLastName')
          .from('action_log', 'log')
          .leftJoin(
            'state',
            'cs',
            'cs.id = log."assessmentLayerCurrentStateId"',
          )
          .leftJoin('state', 'ns', 'ns.id = log."assessmentLayerNextStateId"')
          .leftJoin('member', 'm', 'm.id = log."userId"')
          .where('log."assessmentLayerId" IN (:...layerIds)', {
            layerIds: uniqueLayerIds,
          })
          .andWhere('log."deletedAt" IS NULL')
          .orderBy('log."assessmentLayerId"')
          .addOrderBy('log."createdAt"', 'ASC')
          .getRawMany();

        for (const row of timelineRows) {
          if (!timelineMap.has(row.layerId)) {
            timelineMap.set(row.layerId, []);
          }

          timelineMap.get(row.layerId)!.push({
            createdAt: row.createdAt,
            action: row.action,
            currentState: {
              name: row.currentStateName,
              nameFa: row.currentStateNameFa,
              side: row.currentStateSide,
            },
            nextState: {
              name: row.nextStateName,
              nameFa: row.nextStateNameFa,
              side: row.nextStateSide,
            },
            actor: {
              firstName: row.actorFirstName,
              lastName: row.actorLastName,
            },
          });
        }
      }
    }

    result.data.forEach((asset: any) => {
      let assetDepartmentName = '-';
      let assetManagementName = '-';
      let assetGroupName = '-';

      asset.assessmentRequests?.forEach((req: any) => {
        const org = orgLookup.get(req.applicantId);

        req.departmentName = org?.deputyName ?? '-';
        req.groupName = org?.groupName ?? '-';
        req.managementName = org?.managementName ?? '-';

        if (assetDepartmentName === '-' && req.departmentName !== '-') {
          assetDepartmentName = req.departmentName;
        }

        if (assetManagementName === '-' && req.managementName !== '-') {
          assetManagementName = req.managementName;
        }

        if (assetGroupName === '-' && req.groupName !== '-') {
          assetGroupName = req.groupName;
        }

        req.assessmentLayers?.forEach((layer: any) => {
          layer.cumulativeTestCaseCount = tcCountMap.get(layer.id) ?? 0;

          layer.latestTestCaseChml = {
            blocker: Number(layer.criticalVulnerabilitiesCount) || 0,
            high: Number(layer.highVulnerabilitiesCount) || 0,
            medium: Number(layer.mediumVulnerabilitiesCount) || 0,
            low: Number(layer.lowVulnerabilitiesCount) || 0,
          };

          layer.latestRemediationChml = remChmlMap.get(layer.id) ?? {
            blocker: 0,
            high: 0,
            medium: 0,
            low: 0,
          };

          layer.latestAction = latestActionMap.get(layer.id) ?? null;

          if (filters.withTimeline) {
            layer.timeline = [
              ...(initiatedRegisterTimelineMap.get(req.id) ?? []),
              ...(timelineMap.get(layer.id) ?? []),
            ];
          }
        });
      });

      asset.departmentName = assetDepartmentName;
      asset.managementName = assetManagementName;
      asset.groupName = assetGroupName;
    });

    return result;
  }

  //------------------------------
  async exportAssessmentReports(
    filters: AssessmentReportFilterWithoutPaginateDto,
    format: ExportFormatEnum,
  ) {
    const exportFilters = { ...filters, skip: 0, take: 999999 };
    const { data } = await this.getAssessmentReports(exportFilters);

    data.forEach((asset: any) => {
      asset.assessmentRequests?.forEach((req: any) => {
        req.assessmentLayers?.forEach((layer: any) => {
          const latestAction = layer.latestAction;

          if (latestAction?.action) {
            latestAction.action =
              actionTranslations[latestAction.action] ?? latestAction.action;
          }
        });
      });
    });

    if (format === ExportFormatEnum.JSON) {
      return Buffer.from(JSON.stringify(data, null, 2));
    }

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Assessment Reports');

    worksheet.properties.outlineProperties = {
      summaryBelow: false,
      summaryRight: false,
    };

    worksheet.columns = [
      {
        header: 'Hierarchy (Asset > Request > Layer)',
        key: 'hierarchy',
        width: 65,
      },
      { header: 'Reference ID / Req No.', key: 'refNum', width: 42 },
      { header: 'Type / Environment', key: 'typeEnv', width: 30 },
      {
        header: 'Asset Details (Dep / Mgt / Grp / Baseline)',
        key: 'assetDetails',
        width: 45,
      },
      { header: 'Status / State', key: 'status', width: 38 },
      { header: 'Created / Updated At', key: 'dates', width: 25 },
      { header: 'Items / Iterations', key: 'count', width: 18 },
      { header: 'Critical', key: 'crit', width: 14 },
      { header: 'High', key: 'high', width: 14 },
      { header: 'Medium', key: 'med', width: 14 },
      { header: 'Low', key: 'low', width: 14 },
      { header: 'Latest Action', key: 'latestAction', width: 30 },
      { header: 'Action Side', key: 'actionSide', width: 18 },
    ];

    worksheet.columns.forEach((col) => {
      if (col) col.font = { name: 'Segoe UI', size: 10 };
    });

    const headerRow = worksheet.getRow(1);
    headerRow.height = 30;
    headerRow.font = {
      name: 'Segoe UI',
      bold: true,
      color: { argb: 'FFFFFFFF' },
      size: 11,
    };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1F2937' },
    };
    headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
    headerRow.eachCell((cell, colNumber) => {
      cell.border = {
        bottom: { style: 'medium', color: { argb: 'FF1F2937' } },
        right:
          colNumber < 13
            ? { style: 'thin', color: { argb: 'FF374151' } }
            : undefined,
      };
    });

    worksheet.views = [{ state: 'frozen', xSplit: 0, ySplit: 1 }];

    const formatDate = (dateStr: string) => {
      if (!dateStr) return '-';
      return new Date(dateStr).toISOString().replace('T', ' ').substring(0, 16);
    };

    data.forEach((asset: any) => {
      const department = asset.departmentName || '-';
      const management = asset.managementName || '-';
      const groupName = asset.groupName || '-';
      const accountable =
        (asset.accountableMembers || [])
          .map((m: any) => `${m.firstName || ''} ${m.lastName || ''}`.trim())
          .filter(Boolean)
          .join(', ') || '-';
      const responsible =
        (asset.responsibleMembers || [])
          .map((m: any) => `${m.firstName || ''} ${m.lastName || ''}`.trim())
          .filter(Boolean)
          .join(', ') || '-';

      const assetRow = worksheet.addRow({
        hierarchy: `🏢 ASSET: ${asset.title || 'Unknown'}`,
        refNum: asset.referenceId || '-',
        typeEnv: asset.assetType?.name || asset.assetType?.title || '-',
        assetDetails: `Dep: ${department}\nMgt: ${management}\nGrp: ${groupName}\nAccountable: ${accountable}\nResponsible: ${responsible}`,
        status: '-',
        dates: `C: ${formatDate(asset.createdAt)}\nU: ${formatDate(asset.updatedAt)}`,
        count: `${asset.assessmentRequests?.length || 0} Requests`,
        crit: asset.totalCriticalVulnerabilities || 0,
        high: asset.totalHighVulnerabilities || 0,
        med: asset.totalMediumVulnerabilities || 0,
        low: asset.totalLowVulnerabilities || 0,
        latestAction: '-',
        actionSide: '-',
      });

      assetRow.outlineLevel = 0;
      assetRow.height = 45;
      assetRow.font = {
        name: 'Segoe UI',
        bold: true,
        size: 11,
        color: { argb: 'FF065F46' },
      };
      assetRow.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFECFDF5' },
      };

      asset.assessmentRequests?.forEach((req: any) => {
        const reqRow = worksheet.addRow({
          hierarchy: `      📄 REQ: ${req.requestNumber || 'Unknown'}`,
          refNum: req.requestNumber || '-',
          typeEnv: req.environment?.name || '-',
          assetDetails: `Baseline: ${req.assetToAuditBaseline || '-'}\nDep: ${req.departmentName || '-'}\nMgt: ${req.managementName || '-'}`,
          status: `${req.state?.nameFa || req.state?.name || '-'}${req.isFinalized ? ' ✅' : ''}`,
          dates: `C: ${formatDate(req.createdAt)}\nU: ${formatDate(req.updatedAt)}`,
          count: `${req.assessmentLayers?.length || 0} Layers`,
          crit: req.totalCriticalVulnerabilities || 0,
          high: req.totalHighVulnerabilities || 0,
          med: req.totalMediumVulnerabilities || 0,
          low: req.totalLowVulnerabilities || 0,
          latestAction: '-',
          actionSide: '-',
        });

        reqRow.outlineLevel = 1;
        reqRow.height = 45;
        reqRow.font = {
          name: 'Segoe UI',
          bold: true,
          size: 10,
          color: { argb: 'FF1E3A8A' },
        };
        reqRow.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFEFF6FF' },
        };

        req.assessmentLayers?.forEach((layer: any) => {
          const chml = layer.latestTestCaseChml || {};
          const remChml = layer.latestRemediationChml || {};
          const latestAct = layer.latestAction;
          const actorName = latestAct
            ? `${latestAct.actorFirstName || ''} ${latestAct.actorLastName || ''}`.trim() ||
              '-'
            : '-';
          const actDate = latestAct?.createdAt
            ? formatDate(latestAct.createdAt)
            : '-';

          const layerRow = worksheet.addRow({
            hierarchy: `            🔍 LAYER: ${layer.assessmentType?.name || 'Unknown'}`,
            refNum: '-',
            typeEnv: layer.assessmentType?.description || '-',
            assetDetails: `TC-C:${chml.blocker || 0} TC-H:${chml.high || 0} TC-M:${chml.medium || 0} TC-L:${chml.low || 0}\nRem-C:${remChml.blocker || 0} Rem-H:${remChml.high || 0} Rem-M:${remChml.medium || 0} Rem-L:${remChml.low || 0}`,
            status: layer.state?.nameFa || layer.state?.name || '-',
            dates: `C: ${formatDate(layer.createdAt)}\nU: ${formatDate(layer.updatedAt)}`,
            count: `${layer.iterationCount || 0} Iters\n${layer.cumulativeTestCaseCount || 0} TCs`,
            crit: layer.criticalVulnerabilitiesCount || 0,
            high: layer.highVulnerabilitiesCount || 0,
            med: layer.mediumVulnerabilitiesCount || 0,
            low: layer.lowVulnerabilitiesCount || 0,
            latestAction: latestAct
              ? `${latestAct.action || '-'} (${actorName}) @ ${actDate}`
              : '-',
            actionSide: latestAct?.side || '-',
          });

          layerRow.outlineLevel = 2;
          layerRow.height = 25;
          layerRow.font = {
            name: 'Segoe UI',
            size: 9,
            color: { argb: 'FFB7950B' },
          };
          layerRow.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFFDF2E9' },
          };
        });
      });
    });

    worksheet.eachRow((row, rowNumber) => {
      if (rowNumber > 1) {
        row.eachCell((cell, colNumber) => {
          cell.alignment = {
            vertical: 'middle',
            horizontal:
              colNumber === 1 || colNumber === 4 || colNumber === 6
                ? 'left'
                : 'center',
            wrapText: true,
          };

          cell.border = {
            bottom: { style: 'thin', color: { argb: 'FFE0E0E0' } },
          };

          if (colNumber >= 8 && colNumber <= 11) {
            const value = cell.value as number;
            if (value > 0) {
              cell.font = {
                name: 'Segoe UI',
                bold: true,
                size: row.font?.size || 10,
                color: {
                  argb:
                    colNumber === 8
                      ? 'FFC62828'
                      : colNumber === 9
                        ? 'FFE65100'
                        : colNumber === 10
                          ? 'FFF57F17'
                          : 'FF2E7D32',
                },
              };
            }
          }
        });
      }
    });

    if (format === ExportFormatEnum.CSV) {
      return await workbook.csv.writeBuffer();
    } else {
      return await workbook.xlsx.writeBuffer();
    }
  }

  //------------------------------
  async getOneInfo(input: { id: string; memberRoles: Role[]; member: Member }) {
    const { id, memberRoles, member } = input;
    const restrictPrivateSpecs = hasApplicantRole(memberRoles);

    const actions = await this.actionRepository.findAll({
      select: { id: true, name: true, process: { name: true } },
      relations: ['process'],
      where: {
        roles: { id: In(memberRoles.map((memberRole) => memberRole.id)) },
      },
    });

    const foundRequest =
      await this.assessmentRequestRepository.getRequestWhetherUserCanReadItOrItIsUsers(
        id,
        member,
        memberRoles,
        actions,
        [
          'state',
          'environment',
          'asset.assetType.assetCategory',
          restrictPrivateSpecs
            ? 'requestSpecContents.requestSpecItem'
            : 'requestSpecContents',
          'testcaseContents.testcaseRemediates',
          'testcaseContents.testcaseItem.testcaseGroup',
          'assessmentLayers.assessmentTeams.member',
          'assessmentLayers.assessmentType',
          'assessmentLayers.state',
        ],
      );

    if (!foundRequest) {
      throw new NotFoundException(
        this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
          args: { property: 'request' },
        }),
      );
    }
    if (restrictPrivateSpecs) {
      foundRequest.requestSpecContents = filterPublicRequestSpecContents(
        foundRequest.requestSpecContents,
      );
    }
    const visibleTypes = await getVisibleTestcaseTypes(
      this.dataSource,
      foundRequest.id,
      member.id,
      memberRoles,
      false,
      true,
    );
    foundRequest.testcaseContents = filterTestcaseContents(
      foundRequest.testcaseContents,
      visibleTypes,
    );
    const canViewTestcases =
      visibleTypes.length > 0 &&
      memberRoles.some((role) =>
        ['ciso', 'STO', 'applicant manager', 'applicant'].includes(role.name),
      );
    const visibleVulnerabilityLayerIds = await getVisibleVulnerabilityLayerIds(
      this.dataSource,
      foundRequest,
      member.id,
      memberRoles,
    );
    const canViewVulnerabilityStatus = visibleVulnerabilityLayerIds.size > 0;
    const editAccess = await this.getRequestEditPermissions(
      foundRequest,
      member,
      memberRoles,
      actions,
    );
    if (!foundRequest.assessmentLayers) {
      return {
        ...foundRequest,
        ...editAccess,
        canViewTestcases,
        canViewVulnerabilityStatus,
      };
    }

    await userMapperLevel2<AssessmentLayer, AssessmentTeam>(
      foundRequest.assessmentLayers,
      'assessmentTeams',
      'memberId',
    );

    foundRequest.assessmentLayers.sort((a, b) =>
      a.assessmentType!.name > b.assessmentType!.name
        ? 1
        : b.assessmentType!.name > a.assessmentType!.name
          ? -1
          : 0,
    );

    return {
      ...foundRequest,
      ...editAccess,
      canViewTestcases,
      canViewVulnerabilityStatus,
      assessmentLayers: foundRequest.assessmentLayers.map((layer) =>
        withVulnerabilityStatusVisibility(layer, visibleVulnerabilityLayerIds),
      ),
    };
  }

  //------------------------------
  async getAssessmentVulnerabilityCount(input: {
    id: string;
    memberRoles: Role[];
    member: Member;
  }) {
    const { id, memberRoles, member } = input;

    const actions = await this.actionRepository.findAll({
      select: { id: true, name: true, process: { name: true } },
      relations: { process: true },
      where: {
        roles: { id: In(memberRoles.map((memberRole) => memberRole.id)) },
      },
    });

    const foundRequest =
      await this.assessmentRequestRepository.getRequestWhetherUserCanReadItOrItIsUsers(
        id,
        member,
        memberRoles,
        actions,
        [
          'state',
          'assessmentLayers',
          'assessmentLayers.assessmentType',
          'assessmentLayers.state',
          'assessmentLayers.assessmentTeams.member',
        ],
      );

    if (!foundRequest) {
      throw new NotFoundException(
        this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
          args: { property: 'request' },
        }),
      );
    }

    if (!foundRequest.assessmentLayers) {
      throw new NotFoundException(
        this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
          args: { property: 'layer' },
        }),
      );
    }

    // The existing request access check can narrow joined layers to a single
    // assignment kind. Evaluate the vulnerability policy against all layers
    // only after that request access check has succeeded.
    const assessmentLayers = await this.assessmentLayerRepository.findAll({
      where: { assessmentRequestId: id },
      relations: {
        assessmentType: true,
        state: true,
        assessmentTeams: { member: true },
      },
    });
    const visibleLayerIds = await getVisibleVulnerabilityLayerIds(
      this.dataSource,
      { ...foundRequest, assessmentLayers },
      member.id,
      memberRoles,
    );
    const response: Record<string, Record<string, any>> = {};

    for (const assessmentLayer of assessmentLayers) {
      if (!visibleLayerIds.has(assessmentLayer.id)) continue;
      const assessmentTypeName = assessmentLayer.assessmentType?.name;

      if (!assessmentTypeName) {
        continue;
      }

      response[assessmentTypeName] = {
        layer: assessmentLayer,
        layerId: assessmentLayer.id,
        all:
          assessmentLayer.criticalVulnerabilitiesCount +
          assessmentLayer.highVulnerabilitiesCount +
          assessmentLayer.mediumVulnerabilitiesCount +
          assessmentLayer.lowVulnerabilitiesCount +
          assessmentLayer.notApplicableCount,
        blocker: assessmentLayer.criticalVulnerabilitiesCount,
        high: assessmentLayer.highVulnerabilitiesCount,
        medium: assessmentLayer.mediumVulnerabilitiesCount,
        low: assessmentLayer.lowVulnerabilitiesCount,
        notApplicable: assessmentLayer.notApplicableCount,
      };
    }

    return response;
  }

  //------------------------------
  async getAllInfo(skip: number, take: number) {
    const [foundRequest, total] =
      await this.assessmentRequestRepository.findAllPagination(skip, take, {
        order: { createdAt: 'DESC' },
        relations: {
          environment: true,
          asset: true,
          assessmentLayers: {
            assessmentType: true,
          },
        },
      });

    const result = foundRequest.filter((item) => item.asset != null);
    return { result, count: total };
  }

  async assessmentSearch(
    query: GetAssetsSearchDto,
    _memberRoles: Role[],
    member: Member,
  ) {
    if (!member?.id) {
      throw new ForbiddenException();
    }

    const where: FindOptionsWhere<AssessmentRequest> = {
      applicantId: member.id,
      asset: { referenceId: query.assetReference },
    };

    if (query.assetToAuditBaseline !== undefined) {
      where.assetToAuditBaseline = query.assetToAuditBaseline;
    }

    if (query.onlyActiveRequests) {
      // Drafts can still be submitted; only terminal requests are inactive.
      where.state = {
        name: Not(In([RequestStates.Closed, RequestStates.Cancelled])),
      };
    }

    return this.assessmentRequestRepository.findOne({
      where,
      order: { createdAt: 'DESC', id: 'DESC' },
    });
  }

  //------------------------------
  async cartable(query: GetCartableDto, memberRoles: Role[], member: Member) {
    let actions = await this.actionRepository.findAll({
      select: { id: true, name: true, process: { name: true } },
      relations: { process: true },
      where: {
        roles: {
          id: In(memberRoles.map((memberRole) => memberRole.id)),
        },
      },
    });

    actions = actions.filter(
      (action) =>
        !(
          [ActionEnum.ApprovedModify, ActionEnum.SubmittedModify] as string[]
        ).includes(action.name),
    );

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

    const [fetchedRequests, totalRequests] =
      await this.assessmentRequestRepository.getRequestCartable(
        actions,
        member,
        memberRoles,
        query,
        sortField,
        sortDirection,
      );

    const [fetchedLayers, totalLayers] =
      await this.assessmentLayerRepository.getLayerCartable(
        actions,
        member,
        query,
        sortField,
        sortDirection,
      );

    const layerResult = fetchedLayers.map((layer) => {
      return {
        ...layer.assessmentRequest,
        type: 'Layer',
        state: layer.state,
        updatedAt: layer.updatedAt,
        layerId: layer.id,
        layerDescription: layer.assessmentType?.description,
      };
    });

    let dataToReturn = [...layerResult, ...fetchedRequests];

    dataToReturn.sort((a, b) => {
      let valA: string | Date | undefined | number = a[sortField];
      let valB: string | Date | undefined | number = b[sortField];

      // Handle Date objects
      if (sortField === 'updatedAt' || sortField === 'createdAt') {
        valA = new Date(valA as string).getTime();
        valB = new Date(valB as string).getTime();
      }

      if (!valA || !valB) {
        return 1;
      }

      // Comparison logic
      const directionMultiplier = sortDirection === 'ASC' ? 1 : -1;
      if (valA < valB) return -1 * directionMultiplier;
      if (valA > valB) return 1 * directionMultiplier;
      return 0;
    });

    dataToReturn = dataToReturn.splice(0, 20);

    return {
      data: dataToReturn,
      count: totalRequests + totalLayers,
    };
  }

  //------------------------------
  async getUsersRequests(
    query: FindAllAssessmentQueryDto,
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
    return this.assessmentRequestRepository.getUsersRequests(
      query,
      member,
      memberRoles,
      actions,
    );
  }

  //------------------------------
  async getOneRequestForDataMigration(query: FindOneAssessmentQueryDto) {
    return this.assessmentRequestRepository.findOne({
      where: { requestNumber: query.requestNumber },
    });
  }

  //------------------------------
  private async getRequestEditPermissions(
    request: AssessmentRequest,
    member: Member,
    roles: Role[],
    actions: Pick<Action, 'name' | 'process'>[],
  ) {
    const roleNames = roles.map((role) => role.name);
    const isApplicant = roleNames.includes('applicant');
    const isManager = roleNames.includes('applicant manager');
    const action = requestModifyAction(request.state?.name);
    const hasModifyAction =
      !!action &&
      actions.some(
        (item) =>
          item.name === action &&
          item.process?.name === ProcessEnum.AssessmentRequest,
      );
    let hasApplicantScope =
      (isApplicant && request.applicantId === member.id) ||
      (isManager && request.applicantManagerId === member.id);

    // Preserve the existing applicant-team scope for request edits.
    if (hasModifyAction && !hasApplicantScope && (isApplicant || isManager)) {
      const teamMembers =
        await this.groupMembershipRepository.getUserTeamMembers(member.id);
      hasApplicantScope = teamMembers.includes(request.applicantId);
    }

    return getRequestEditAccess({
      state: request.state?.name,
      roleNames,
      hasModifyAction,
      hasApplicantScope,
    });
  }

  //------------------------------
  async updateAssessmentRequest(
    requestId: string,
    data: UpdateRequestDto,
    currentMember: Member,
    memberRoles: Role[],
  ) {
    await this.dataSource.transaction(async (manager) => {
      const request = await manager.findOne(AssessmentRequest, {
        where: { id: requestId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!request) {
        throw new BadRequestException(
          this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
            args: { property: 'request' },
          }),
        );
      }

      const state = await manager.findOne(State, {
        where: { id: request.stateId },
      });

      if (!state) throw new ForbiddenException();
      request.state = state;

      const actions = await this.actionRepository.findAll({
        select: { id: true, name: true, process: { name: true } },
        relations: ['process'],
        where: { roles: { id: In(memberRoles.map((role) => role.id)) } },
      });

      const access = await this.getRequestEditPermissions(
        request,
        currentMember,
        memberRoles,
        actions,
      );

      if (!access.canEditRequestFields) throw new ForbiddenException();

      if (
        data.info != null &&
        data.info !== request.info &&
        !access.canEditRequestInfo
      ) {
        throw new ForbiddenException('ویرایش توضیحات درخواست مجاز نیست');
      }

      const changes: {
        environmentId?: string;
        info?: string;
        asset?: { id: string };
        assetToAuditBaseline?: string;
        groupId?: string;
        applicantManagerId?: string;
      } = {};
      const hasAssetChange =
        data.assetReferenceId !== undefined ||
        data.assetToAuditBaseline !== undefined;
      if (hasAssetChange) {
        if (!access.canEditRequestAsset) throw new ForbiddenException();
        if (
          !data.assetReferenceId?.trim() ||
          !data.assetToAuditBaseline?.trim()
        ) {
          throw new BadRequestException('Asset and baseline are both required');
        }
        const asset = await manager.findOne(AssetToAudit, {
          where: {
            referenceId: data.assetReferenceId,
            baseline: data.assetToAuditBaseline,
          },
          relations: { assetType: true },
        });
        if (!asset?.assetType || asset.assetType.isArchived) {
          throw new BadRequestException(
            this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
              args: { property: 'assetToAudit' },
            }),
          );
        }
        // Check the destination group, not just permissions on the old request.
        const memberships = await manager.find(GroupMembership, {
          where: { group: { assetId: asset.id, archived: false } },
          order: { id: 'ASC' },
        });
        const lead = selectRequestAssetLead(memberships, {
          actorId: currentMember.id,
          actorIsManager: memberRoles.some(
            (role) => role.name === 'applicant manager',
          ),
          applicantId: request.applicantId,
          currentGroupId: request.groupId,
          currentManagerId: request.applicantManagerId,
          approved: state.name === RequestStates.Approved,
        });
        if (!lead) {
          throw new ForbiddenException(
            state.name === RequestStates.Approved
              ? 'دارایی انتخاب شده باید در دسترس تیم درخواست و مدیر متقاضی فعلی باشد'
              : 'دارایی انتخاب شده باید در دسترس متقاضی و تیم درخواست باشد',
          );
        }
        changes.asset = { id: asset.id };
        changes.assetToAuditBaseline = asset.baseline;
        changes.groupId = lead.groupId;
        changes.applicantManagerId = lead.userId;
      }
      if (data.environmentId) {
        const environment = await manager.findOne(Environment, {
          where: { id: data.environmentId },
        });

        if (!environment) {
          throw new BadRequestException(
            this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
              args: { property: 'environment' },
            }),
          );
        }

        changes.environmentId = environment.id;
      }

      if (access.canEditRequestInfo && data.info != null) {
        changes.info = data.info;
      }

      const typeIds = [...new Set(data.assessmentTypeIds)];
      const assessmentTypes = await manager.find(AssessmentType, {
        where: { id: In(typeIds) },
      });

      if (!typeIds.length || assessmentTypes.length !== typeIds.length) {
        throw new BadRequestException(
          this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
            args: { property: 'AssessmentType' },
          }),
        );
      }

      const layers = await manager.find(AssessmentLayer, {
        where: { assessmentRequestId: request.id },
      });

      if (Object.keys(changes).length) {
        await manager.update(AssessmentRequest, { id: request.id }, changes);
      }

      for (const layer of layers) {
        if (!typeIds.includes(layer.assessmentTypeId)) {
          await manager.softDelete(AssessmentLayer, { id: layer.id });
        }
      }

      for (const assessmentType of assessmentTypes) {
        if (
          !layers.some(
            (layer) => layer.assessmentTypeId === assessmentType.id,
          ) &&
          layers[0]?.stateId
        ) {
          const layer = await manager.save(AssessmentLayer, {
            stateId: layers[0].stateId,
            assessmentRequestId: request.id,
            assessmentTypeId: assessmentType.id,
          });

          const layerChangeLog =
            await this.changelogService.buildAndEnrichChangeLog(
              {},
              layer,
              this.configFactory.getAssessmentLayerConfig(),
            );

          await this.actionLogRepository.save(
            {
              action: ActionEnum.InitiatedRegister,
              userId: currentMember.id,
              roleIds: memberRoles.map((role) => role.id),
              status: ActionLogStatusEnum.SUCCESS,
              assessmentRequestId: request.id,
              assessmentLayerId: layer.id,
              assessmentLayerCurrentStateId: null,
              assessmentLayerNextStateId: layer.stateId,
              changes: layerChangeLog,
            },
            manager,
          );
        }
      }
    });
  }

  async requestClosure(
    id: string,
    data: RequestClosureDto,
    member: Member,
    memberRoles: Role[],
  ) {
    const request = await this.assessmentRequestRepository.findOne({
      where: { id },
      relations: {
        assessmentLayers: true,
        asset: true,
        applicant: true,
        applicantManager: true,
      },
    });
    if (!request || !request.assessmentLayers) {
      throw new NotFoundException(
        this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
          args: { property: 'request' },
        }),
      );
    }

    const requestCurrentStateId = request.stateId;

    const { process, action } = await this.getProcessAndAction(
      ProcessEnum.AssessmentRequest,
      ActionEnum.StatusReportedFinalize,
    );
    const stateTransition = await this.stateTransitionService.getNextStatus({
      processId: process.id,
      actionId: action.id,
      currentStateId: request.stateId,
    });

    const layerAction = ActionEnum.LayerAssessmentFulfilledClose;

    const { process: processLayer, action: actionLayer } =
      await this.getProcessAndAction(ProcessEnum.AssessmentLayer, layerAction);
    const stateTransitionLayer =
      await this.stateTransitionService.getNextStatus({
        processId: processLayer.id,
        actionId: actionLayer.id,
        currentStateId: request.assessmentLayers[0].stateId,
      });
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      request.finalState = data.finalState;
      request.stateId = stateTransition.id;
      await queryRunner.manager.save(request);
      for (let i = 0; i < request.assessmentLayers.length; i++) {
        const assessmentLayer = request.assessmentLayers[i];
        const layerCurrentStateId = assessmentLayer.stateId;
        assessmentLayer.stateId = stateTransitionLayer.id;
        await queryRunner.manager.save(assessmentLayer);

        await this.actionLogBufferService.flushToActionLog(
          {
            assessmentRequestId: assessmentLayer.assessmentRequestId,
            assessmentLayerId: assessmentLayer.id,
          },
          {
            userId: member.id,
            roleIds: memberRoles.map((r) => r.id),
            action: layerAction,
            status: ActionLogStatusEnum.SUCCESS,
            assessmentRequestCurrentStateId: request.stateId,
            assessmentLayerCurrentStateId: layerCurrentStateId,
            assessmentLayerNextStateId: stateTransition?.id,
          },
          queryRunner,
        );
      }
      // Adding comment for the request
      if (data.comment) {
        const user = await this.memberRepository.findOne({
          where: { id: member.id },
          relations: { roles: true },
        });
        const roleId = user!.roles!.find((role) => role.name === 'ciso')?.id;
        const reqComment = new RequestComment({
          comment: data.comment,
          memberId: member.id,
          requestId: id,
          roleId,
        });
        await queryRunner.manager.save(reqComment);
      }
      // Adding comment for the request
      await queryRunner.commitTransaction();

      await this.flushRequestStateActionLog({
        action: ActionEnum.StatusReportedFinalize,
        member,
        memberRoles,
        assessmentRequestId: request.id,
        currentStateId: requestCurrentStateId,
        nextStateId: stateTransition.id,
      });

      await this.sendClosedNotification(request);
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  //------------------------------
  async cancelRequest(
    id: string,
    data: CancelRequestDto,
    member: Member,
    memberRoles: Role[],
  ) {
    const request = await this.assessmentRequestRepository.findOne({
      where: { id },
      relations: {
        assessmentLayers: true,
        asset: true,
        applicant: true,
        applicantManager: true,
      },
    });

    if (!request || !request.assessmentLayers) {
      throw new NotFoundException(
        this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
          args: { property: 'request' },
        }),
      );
    }

    const requestCurrentStateId = request.stateId;

    const { process: reqProcess, action: reqAction } =
      await this.getProcessAndAction(
        ProcessEnum.AssessmentRequest,
        ActionEnum.CancelRequest,
      );

    const cancelledRequestState =
      await this.stateTransitionService.getNextStatus({
        processId: reqProcess.id,
        actionId: reqAction.id,
        currentStateId: request.stateId,
      });

    if (!cancelledRequestState) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
          args: {
            property: 'cancelled state transition for current request state',
          },
        }),
      );
    }

    const { process: layerProcess, action: layerAction } =
      await this.getProcessAndAction(
        ProcessEnum.AssessmentLayer,
        ActionEnum.CancelRequest,
      );

    const cancelledLayerState = await this.stateTransitionService.getNextStatus(
      {
        processId: layerProcess.id,
        actionId: layerAction.id,
        currentStateId: request.assessmentLayers[0].stateId,
      },
    );

    if (!cancelledLayerState) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
          args: { property: 'cancelled layer state transition' },
        }),
      );
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      request.stateId = cancelledRequestState.id;
      await queryRunner.manager.save(request);

      for (const assessmentLayer of request.assessmentLayers) {
        const layerCurrentStateId = assessmentLayer.stateId;
        assessmentLayer.stateId = cancelledLayerState.id;
        await queryRunner.manager.save(assessmentLayer);

        await this.actionLogBufferService.flushToActionLog(
          {
            assessmentRequestId: assessmentLayer.assessmentRequestId,
            assessmentLayerId: assessmentLayer.id,
          },
          {
            userId: member.id,
            roleIds: memberRoles.map((r) => r.id),
            action: ActionEnum.CancelRequest,
            status: ActionLogStatusEnum.SUCCESS,
            assessmentRequestCurrentStateId: requestCurrentStateId,
            assessmentRequestNextStateId: cancelledRequestState.id,
            assessmentLayerCurrentStateId: layerCurrentStateId,
            assessmentLayerNextStateId: cancelledLayerState.id,
          },
          queryRunner,
        );
      }

      if (data.comment) {
        const user = await this.memberRepository.findOne({
          where: { id: member.id },
          relations: { roles: true },
        });

        const roleId = user!.roles!.find(
          (role) => role.name === 'ciso' || role.name.toLowerCase() === 'sto',
        )?.id;

        const reqComment = new RequestComment({
          comment: data.comment,
          memberId: member.id,
          requestId: id,
          roleId,
        });

        await queryRunner.manager.save(reqComment);
      }

      await queryRunner.commitTransaction();

      await this.flushRequestStateActionLog({
        action: ActionEnum.CancelRequest,
        member,
        memberRoles,
        assessmentRequestId: request.id,
        currentStateId: requestCurrentStateId,
        nextStateId: cancelledRequestState.id,
      });

      await this.sendCancelledNotification(request);
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  //------------------------------
  private async sendCancelledNotification(
    request: AssessmentRequest,
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_CANCELLED',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;
    if (!notificationEvent?.id) {
      return;
    }

    // const applicantEmail = `${request.applicant?.username}@isc.co.ir`;
    // const applicantManagerEmail = `${request.applicantManager?.username}@isc.co.ir`;

    const applicantEmail = `k_hayrapetian@isc.co.ir`;
    const applicantManagerEmail = `m_bazzaz@isc.co.ir`;
    const cancellationDateTime = new Date();

    await this.notificationService.sendNotification({
      sourceId: request.id,
      eventTypeId: notificationEvent.id,
      identifier: request.id,
      data: {
        Email: {
          To: [applicantEmail, applicantManagerEmail],
        },
        Template_Data: {
          RequestNumber: request.requestNumber,
          ...assetData(request),
          CancellationDateTime: this.formatJalaliDateTime(cancellationDateTime),
        },
      },
      scheduledAt: cancellationDateTime.toISOString(),
      maxRetryCount: 3,
    });
  }

  //------------------------------
  private async flushRequestStateActionLog(input: {
    action: ActionEnum;
    member: Member;
    memberRoles: Role[];
    assessmentRequestId: string;
    currentStateId?: string | null;
    nextStateId?: string | null;
  }) {
    await this.actionLogBufferService.flushToActionLog(
      { assessmentRequestId: input.assessmentRequestId },
      {
        userId: input.member.id,
        roleIds: input.memberRoles.map((role) => role.id),
        action: input.action,
        status: ActionLogStatusEnum.SUCCESS,
        assessmentRequestCurrentStateId: input.currentStateId ?? null,
        assessmentRequestNextStateId: input.nextStateId ?? null,
        assessmentLayerCurrentStateId: null,
        assessmentLayerNextStateId: null,
      },
    );
  }

  //------------------------------
  private async flushLayerStateActionLog(input: {
    action: ActionEnum;
    member: Member;
    memberRoles: Role[];
    assessmentRequestId: string;
    assessmentLayerId: string;
    layerCurrentStateId?: string | null;
    layerNextStateId?: string | null;
    requestCurrentStateId?: string | null;
    requestNextStateId?: string | null;
  }) {
    await this.actionLogBufferService.flushToActionLog(
      {
        assessmentRequestId: input.assessmentRequestId,
        assessmentLayerId: input.assessmentLayerId,
      },
      {
        userId: input.member.id,
        roleIds: input.memberRoles.map((role) => role.id),
        action: input.action,
        status: ActionLogStatusEnum.SUCCESS,
        assessmentRequestCurrentStateId: input.requestCurrentStateId ?? null,
        assessmentRequestNextStateId: input.requestNextStateId ?? null,
        assessmentLayerCurrentStateId: input.layerCurrentStateId ?? null,
        assessmentLayerNextStateId: input.layerNextStateId ?? null,
      },
    );
  }

  //------------------------------
  private async flushManyLayerStateActionLogs(input: {
    action: ActionEnum;
    member: Member;
    memberRoles: Role[];
    assessmentRequestId: string;
    layers: { id: string; stateId: string }[];
    nextLayerStateId?: string | null;
    requestCurrentStateId?: string | null;
    requestNextStateId?: string | null;
  }) {
    for (const layer of input.layers) {
      await this.flushLayerStateActionLog({
        action: input.action,
        member: input.member,
        memberRoles: input.memberRoles,
        assessmentRequestId: input.assessmentRequestId,
        assessmentLayerId: layer.id,
        layerCurrentStateId: layer.stateId,
        layerNextStateId: input.nextLayerStateId ?? null,
        requestCurrentStateId: input.requestCurrentStateId ?? null,
        requestNextStateId: input.requestNextStateId ?? null,
      });
    }
  }

  private async sendDraftRegisterNotification(
    request: AssessmentRequest,
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_SUBMITTED',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;

    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request draft registered notification event type was not found',
      );
    }

    const submissionDateTime = new Date().toISOString();
    const requestUrl = Dotenv.instance.env.CARTABLE_URL;
    const applicantManagerEmail = `k_hayrapetian@isc.co.ir`;

    await this.notificationService.sendNotification({
      sourceId: request.id,
      eventTypeId: notificationEvent.id,
      identifier: request.id,
      data: {
        Email: {
          To: [applicantManagerEmail],
        },
        Template_Data: {
          RequestNumber: request.requestNumber,
          ...assetData(request),
          AssessmentLayers: requestLayerNames(request),
          ...applicantData(request),
          SubmissionDateTime: this.formatJalaliDateTime(new Date()),
          RequestUrl: requestUrl,
        },
      },
      scheduledAt: submissionDateTime,
      maxRetryCount: 3,
    });
  }

  //------------------------------
  private async sendSubmittedApproveNotification(
    request: AssessmentRequest,
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_SUBMITTED_APPROVE',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;

    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request draft registered notification event type was not found',
      );
    }

    const submissionDateTime = new Date().toISOString();
    const requestUrl = Dotenv.instance.env.CARTABLE_URL;

    // const ciso = await this.memberRepository.findCiso();
    // const allSTOs = await this.memberRepository.findSTOs();

    // const cisoEmails = [`${ciso.username}@isc.co.ir`];
    // const stoEmails = allSTOs.map((sto) => `${sto.username}@isc.co.ir`);

    const cisoEmails = `k_hayrapetian@isc.co.ir`;
    const stoEmails = `m_bazzaz@isc.co.ir`;
    const recipientEmails = [cisoEmails, stoEmails];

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
          AssetName: request.asset?.title ?? '',
          ...applicantData(request),
          ApprovalDateTime: this.formatJalaliDateTime(request.updatedAt),
          RequestUrl: requestUrl,
        },
      },
      scheduledAt: submissionDateTime,
      maxRetryCount: 3,
    });
  }

  //------------------------------
  private async sendSubmittedDeclineNotification(
    request: AssessmentRequest,
    member: Member,
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_SUBMITTED_DECLINE',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;

    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request draft registered notification event type was not found',
      );
    }

    const submissionDateTime = new Date().toISOString();
    const requestUrl = Dotenv.instance.env.CARTABLE_URL;

    const applicantEmail = `k_hayrapetian@isc.co.ir`;
    const applicantManagerName =
      `${member.firstName ?? ''} ${member.lastName ?? ''}`.trim();

    const comments = await this.requestCommentService.findAllPagination(
      0,
      10,
      request.id,
    );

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
          ...assetData(request),
          ApplicantManagerName: applicantManagerName,
          DeclineDateTime: this.formatJalaliDateTime(new Date()),
          LatestRequestComment: comments[0][0].comment,
          RequestUrl: requestUrl,
        },
      },
      scheduledAt: submissionDateTime,
      maxRetryCount: 3,
    });
  }

  //------------------------------
  private async sendSecurityDisapprovedNotification(
    request: AssessmentRequest,
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_SECURITY_DISAPPROVED',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;

    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request security disapproved notification event type was not found',
      );
    }

    const comments = await this.requestCommentService.findAllPagination(
      0,
      10,
      request.id,
    );

    // const applicantEmail = `${request.applicant?.username}@isc.co.ir`;
    // const applicantManagerEmail = `${request.applicantManager?.username}@isc.co.ir`;
    const applicantEmail = `k_hayrapetian@isc.co.ir`;
    const applicantManagerEmail = `m_bazzaz@isc.co.ir`;

    const disapproveDateTime = new Date().toISOString();

    await this.notificationService.sendNotification({
      sourceId: request.id,
      eventTypeId: notificationEvent.id,
      identifier: request.id,
      data: {
        Email: {
          To: [applicantManagerEmail, applicantEmail],
        },
        Template_Data: {
          RequestNumber: request.requestNumber,
          ...assetData(request),
          ApplicantName: applicantData(request).ApplicantName,
          DisapproveDateTime: this.formatJalaliDateTime(
            request.updatedAt ?? new Date(),
          ),
          LatestRequestComment: comments[0][0].comment,
        },
      },
      scheduledAt: disapproveDateTime,
      maxRetryCount: 3,
    });
  }

  //------------------------------
  private async sendClosedNotification(
    request: AssessmentRequest,
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_CLOSED',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;

    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request closed notification event type was not found',
      );
    }

    // const applicantEmail = `${request.applicant?.username}@isc.co.ir`;
    // const applicantManagerEmail = `${request.applicantManager?.username}@isc.co.ir`;
    const applicantEmail = `k_hayrapetian@isc.co.ir`;
    const applicantManagerEmail = `m_bazzaz@isc.co.ir`;

    const closureDateTime = request.updatedAt ?? new Date();

    await this.notificationService.sendNotification({
      sourceId: request.id,
      eventTypeId: notificationEvent.id,
      identifier: request.id,
      data: {
        Email: {
          To: [applicantEmail, applicantManagerEmail],
        },
        Template_Data: {
          RequestNumber: request.requestNumber,
          ...assetData(request),
          ClosureDateTime: this.formatJalaliDateTime(closureDateTime),
        },
      },
      scheduledAt: closureDateTime.toISOString(),
      maxRetryCount: 3,
    });
  }

  //------------------------------
  private async sendReopenedNotification(
    request: AssessmentRequest,
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_REOPENED',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;

    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request reopened notification event type was not found',
      );
    }

    // const applicantEmail = `${request.applicant?.username}@isc.co.ir`;
    // const applicantManagerEmail = `${request.applicantManager?.username}@isc.co.ir`;
    const applicantEmail = `k_hayrapetian@isc.co.ir`;
    const applicantManagerEmail = `m_bazzaz@isc.co.ir`;

    const reopenDateTime = request.updatedAt ?? new Date();

    await this.notificationService.sendNotification({
      sourceId: request.id,
      eventTypeId: notificationEvent.id,
      identifier: request.id,
      data: {
        Email: {
          To: [applicantEmail, applicantManagerEmail],
        },
        Template_Data: {
          RequestNumber: request.requestNumber,
          ...assetData(request),
          ...applicantData(request),
          AssessmentLayer: requestLayerNames(request),
          ReopenDateTime: this.formatJalaliDateTime(reopenDateTime),
        },
      },
      scheduledAt: reopenDateTime.toISOString(),
      maxRetryCount: 3,
    });
  }

  //------------------------------
  private formatJalaliDateTime(date: Date, timeZone = 'Asia/Tehran'): string {
    const tehranDate = formatInTimeZone(date, timeZone, 'yyyy-MM-dd HH:mm');

    const [gregorianDate, time] = tehranDate.split(' ');
    const [year, month, day] = gregorianDate.split('-').map(Number);

    const { jy, jm, jd } = toJalaali(year, month, day);

    return `${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')} ${time}`;
  }

  //------------------------------
  private parseMigrationDate(dateString?: string): Date | undefined {
    if (!dateString) {
      return undefined;
    }

    const [month, day, year] = dateString.split('/').map(Number);

    if (!month || !day || !year) {
      throw new BadRequestException(
        'Invalid createdAt format. Expected MM/DD/YYYY',
      );
    }

    const date = new Date(year, month - 1, day);

    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day
    ) {
      throw new BadRequestException('Invalid createdAt date');
    }

    return date;
  }
}
