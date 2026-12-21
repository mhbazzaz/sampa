import { assetData } from '../helpers/notification-data';
import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { formatInTimeZone } from 'date-fns-tz';
import { toJalaali } from 'jalaali-js';
import { I18nService } from 'nestjs-i18n';
import { ActionLogBufferService } from 'src/action-log/services/action-log-buffer.service';
import { Action } from 'src/action/entities/action.entity';
import { ActionRepository } from 'src/action/repositories/action.repository';
import { LayerStates, RequestStates } from 'src/common/enums';
import { ActionLogStatusEnum } from 'src/common/enums/action-log.enum';
import { ActionEnum } from 'src/common/enums/action.enum';
import { CategoryEnum } from 'src/common/enums/category.enum';
import { ProcessEnum } from 'src/common/enums/process.enum';
import { GetCartableDto } from 'src/common/pagination-dto/get-cartable.dto';
import { AbstractRepository } from 'src/database/abstract.repository';
import { GroupMembershipRepository } from 'src/group-membership/repositories/group-membership.repository';
import { Member } from 'src/member/entities/member.entity';
import { MemberRepository } from 'src/member/repositories/member.repository';
import {
  NotificationEvent,
  NotificationService,
} from 'src/notification/notification.service';
import { ProcessRepository } from 'src/process/repositories/process.repository';
import { Role } from 'src/role/entities/role.entity';
import { StateTransitionRepository } from 'src/state-transition/repositories/state-transition.repository';
import { StateTransitionService } from 'src/state-transition/services/state-transition.service';
import { State } from 'src/states/entities/state.entity';
import { StatesRepository } from 'src/states/repositories/state.repository';
import {
  Brackets,
  DataSource,
  DeepPartial,
  In,
  Not,
  Repository,
} from 'typeorm';
import { FindAllAssessmentLayersQueryDto } from '../dto/input/find-all-assessment-layers-query.dto';
import { UpdateAssessmentLayerAuditorsDto } from '../dto/input/update-assessment-layer-add-auditors.dto';
import { UpdateAssessmentLayerAddSAMsDto } from '../dto/input/update-assessment-layer-add-sam.dto';
import { UpdateAssessmentLayerAddSupervisorsDto } from '../dto/input/update-assessment-layer-add-supervisors.dto';
import { UpdateLayerAuditorsForDataMigrationDto } from '../dto/input/update-layer-add-auditors-data-migration.dto';
import { UpdateLayerAddSAMsForDataMigrationDto } from '../dto/input/update-layer-add-sam-data-migration.dto';
import { UpdateLayerAddSupervisorsForDataMigrationDto } from '../dto/input/update-layer-add-supervisors-data-migration.dto';
import { AssessmentLayer } from '../entities/assessment-layer.entity';
import { AssessmentRequest } from '../entities/assessment-request.entity';
import { AssessmentTeamRepository } from './assessment-team.repository';

@Injectable()
export class AssessmentLayerRepository extends AbstractRepository<AssessmentLayer> {
  constructor(
    @InjectRepository(AssessmentLayer)
    private assessmentLayerRepository: Repository<AssessmentLayer>,
    @InjectRepository(AssessmentRequest)
    private assessmentRequestRepository: Repository<AssessmentRequest>,
    private readonly memberRepository: MemberRepository,
    private assessmentTeamRepository: AssessmentTeamRepository,
    private stateTransitionRepository: StateTransitionRepository,
    private groupMembershipRepository: GroupMembershipRepository,
    private statesRepository: StatesRepository,
    private processRepository: ProcessRepository,
    private actionRepository: ActionRepository,
    private stateTransitionService: StateTransitionService,
    private readonly dataSource: DataSource,
    private readonly i18nService: I18nService,
    private readonly actionLogBufferService: ActionLogBufferService,
    private readonly notificationService: NotificationService,
  ) {
    super(assessmentLayerRepository, i18nService);
  }

  //------------------------------
  async updateManyStateByAssessmentRequestId(
    requestId: string,
    data: DeepPartial<AssessmentLayer>,
  ) {
    this.assessmentLayerRepository.update(
      { assessmentRequestId: requestId },
      data,
    );
  }

  //------------------------------
  async addSupervisor(
    data: UpdateAssessmentLayerAddSupervisorsDto,
    member: Member,
    memberRoles: Role[],
  ): Promise<boolean> {
    const queryRunner = this.dataSource.createQueryRunner();

    const pendingNotifications: Array<{
      request: AssessmentRequest;
      supervisor: Member;
      assessmentLayer: string;
    }> = [];

    try {
      await queryRunner.connect();
      await queryRunner.startTransaction();

      for (const element of data.dataList) {
        const layer = await this.findOne({
          where: { id: element.layerId },
          relations: {
            assessmentRequest: true,
            assessmentType: true,
          },
        });

        if (!layer) {
          throw new BadRequestException(
            this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
              args: { property: 'layer' },
            }),
          );
        }

        const layerCurrentStateId = layer.stateId;

        await this.assessmentTeamRepository.findAndDeleteTransactionable(
          {
            assessmentLayerId: element.layerId,
            memberId: Not(In(element.supervisorIds)),
            isLead: true,
            isMember: false,
          },
          queryRunner,
        );

        const assignedSupervisors: Member[] = [];

        for (const supervisorId of element.supervisorIds) {
          const supervisor = await this.memberRepository.findOne({
            where: { id: supervisorId },
          });

          if (!supervisor) {
            throw new BadRequestException(
              this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
                args: { property: 'Supervisor member' },
              }),
            );
          }

          const groupMembership =
            await this.assessmentTeamRepository.findOneTransactionable(
              {
                where: {
                  memberId: supervisorId,
                  assessmentLayerId: element.layerId,
                  isLead: true,
                  isMember: false,
                },
              },
              queryRunner,
            );

          if (groupMembership) {
            continue;
          }

          await this.assessmentTeamRepository.saveTransactionable(
            {
              assessmentLayerId: element.layerId,
              memberId: supervisorId,
              isLead: true,
              isMember: false,
            },
            queryRunner,
          );

          assignedSupervisors.push(supervisor);
        }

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
            name: element.action,
            processId: process.id,
          },
        });

        if (!action) {
          throw new InternalServerErrorException(
            `action not found: name: ${element.action} _ processId: ${process.id}`,
          );
        }

        const stateTransition = await this.stateTransitionService.getNextStatus(
          {
            processId: process.id,
            actionId: action.id,
            currentStateId: layer.stateId,
          },
        );

        await queryRunner.manager.update(
          AssessmentLayer,
          { id: layer.id },
          { stateId: stateTransition.id },
        );

        await this.actionLogBufferService.flushToActionLog(
          {
            assessmentRequestId: layer.assessmentRequestId,
            assessmentLayerId: layer.id,
          },
          {
            userId: member.id,
            roleIds: memberRoles.map((r) => r.id),
            action: element.action as ActionEnum,
            status: ActionLogStatusEnum.SUCCESS,
            assessmentRequestCurrentStateId:
              layer.assessmentRequest?.stateId ?? null,
            assessmentRequestNextStateId:
              layer.assessmentRequest?.stateId ?? null,
            assessmentLayerCurrentStateId: layerCurrentStateId,
            assessmentLayerNextStateId: stateTransition.id,
          },
          queryRunner,
        );

        if (assignedSupervisors.length > 0) {
          const request = await queryRunner.manager.findOne(AssessmentRequest, {
            where: { id: layer.assessmentRequestId },
            relations: {
              applicant: true,
              asset: true,
            },
          });

          if (!request) {
            throw new BadRequestException('Assessment request was not found');
          }

          const assessmentLayerDescription = layer.assessmentType?.description;

          for (const supervisor of assignedSupervisors) {
            pendingNotifications.push({
              request,
              supervisor,
              assessmentLayer: assessmentLayerDescription!,
            });
          }
        }
      }

      await queryRunner.commitTransaction();
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }

      throw error;
    } finally {
      await queryRunner.release();
    }

    for (const notification of pendingNotifications) {
      try {
        await this.sendSupervisorAssignedNotification(
          notification.request,
          notification.supervisor,
          notification.assessmentLayer,
        );
      } catch (error) {
        console.log(
          `Failed to send supervisor assignment notification: requestId=${notification.request.id}, supervisorId=${notification.supervisor.id}, assessmentLayer=${notification.assessmentLayer}`,
          error.message,
        );
      }
    }

    return true;
  }

  //------------------------------
  async addSupervisorForDataMigration(
    data: UpdateLayerAddSupervisorsForDataMigrationDto,
  ): Promise<boolean> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      for (let i = 0; i < data.dataList.length; i++) {
        const element = data.dataList[i];

        const layer = await this.findOne({
          where: { id: element.layerId },
          relations: { assessmentRequest: true },
        });

        if (!layer) {
          throw new BadRequestException(
            this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
              args: { property: 'layer' },
            }),
          );
        }

        await this.assessmentTeamRepository.findAndDeleteTransactionable(
          {
            assessmentLayerId: element.layerId,
            memberId: Not(In(element.supervisorIds)),
            isLead: true,
            isMember: false,
          },
          queryRunner,
        );

        for (let i = 0; i < element.supervisorIds.length; i++) {
          const supervisorId = element.supervisorIds[i];
          const groupMembership =
            await this.assessmentTeamRepository.findOneTransactionable(
              {
                where: {
                  memberId: supervisorId,
                  assessmentLayerId: element.layerId,
                  isLead: true,
                  isMember: false,
                },
              },
              queryRunner,
            );

          if (groupMembership) {
            continue;
          }

          await this.assessmentTeamRepository.saveTransactionable(
            {
              assessmentLayerId: element.layerId,
              memberId: supervisorId,
              isLead: true,
              isMember: false,
            },
            queryRunner,
          );
        }
      }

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
  async addSAM(
    data: UpdateAssessmentLayerAddSAMsDto,
    member: Member,
    memberRoles: Role[],
  ): Promise<boolean> {
    const queryRunner = this.dataSource.createQueryRunner();

    const pendingNotifications: Array<{
      request: AssessmentRequest;
      sam: Member;
      assessmentLayer: string;
    }> = [];

    try {
      await queryRunner.connect();
      await queryRunner.startTransaction();

      for (let i = 0; i < data.dataList.length; i++) {
        const element = data.dataList[i];

        const layer = await this.findOne({
          where: { id: element.layerId },
          relations: { assessmentRequest: true, assessmentType: true, state: true },
        });

        if (!layer) {
          throw new BadRequestException(
            this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
              args: { property: 'layer' },
            }),
          );
        }

        const layerCurrentStateId = layer.stateId;

        await this.assessmentTeamRepository.findAndDeleteTransactionable(
          {
            assessmentLayerId: element.layerId,
            memberId: Not(In(element.SAMIds)),
            isLead: true,
            isMember: false,
          },
          queryRunner,
        );

        const assignedSams: Member[] = [];

        for (let j = 0; j < element.SAMIds.length; j++) {
          const samId = element.SAMIds[j];

          const samMember = await this.memberRepository.findOne({
            where: { id: samId },
          });

          if (!samMember) {
            throw new BadRequestException(
              this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
                args: { property: 'SAM member' },
              }),
            );
          }

          const groupMembership =
            await this.assessmentTeamRepository.findOneTransactionable(
              {
                where: {
                  memberId: samId,
                  assessmentLayerId: element.layerId,
                  isLead: true,
                  isMember: false,
                },
              },
              queryRunner,
            );

          if (!groupMembership) {
            await this.assessmentTeamRepository.saveTransactionable(
              {
                assessmentLayerId: element.layerId,
                memberId: samId,
                isSAM: true,
                isLead: false,
                isMember: false,
              },
              queryRunner,
            );

            assignedSams.push(samMember);
          }
        }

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
            name: element.action,
            processId: process.id,
          },
        });

        if (!action) {
          throw new InternalServerErrorException(
            `action not found: name: ${element.action} _ processId: ${process.id}`,
          );
        }

        const stateTransition = await this.stateTransitionService.getNextStatus(
          {
            processId: process.id,
            actionId: action.id,
            currentStateId: layer.stateId,
          },
        );

        await queryRunner.manager.update(
          AssessmentLayer,
          { id: layer.id },
          { stateId: stateTransition.id },
        );

        await this.actionLogBufferService.flushToActionLog(
          {
            assessmentRequestId: layer.assessmentRequestId,
            assessmentLayerId: layer.id,
          },
          {
            userId: member.id,
            roleIds: memberRoles.map((r) => r.id),
            action: element.action as ActionEnum,
            status: ActionLogStatusEnum.SUCCESS,
            assessmentRequestCurrentStateId:
              layer.assessmentRequest?.stateId ?? null,
            assessmentRequestNextStateId:
              layer.assessmentRequest?.stateId ?? null,
            assessmentLayerCurrentStateId: layerCurrentStateId,
            assessmentLayerNextStateId: stateTransition.id,
          },
          queryRunner,
        );

        if (assignedSams.length > 0) {
          const request = await queryRunner.manager.findOne(AssessmentRequest, {
            where: { id: layer.assessmentRequestId },
            relations: {
              applicant: true,
              applicantManager: true,
              assessmentLayers: {
                assessmentType: true,
              },
              asset: true,
            },
          });

          if (!request) {
            throw new BadRequestException('Assessment request was not found');
          }

          for (const sam of assignedSams) {
            pendingNotifications.push({
              request,
              sam,
              assessmentLayer:
                layer.assessmentType?.description || layer.assessmentType?.name || '',
            });
          }
        }
      }

      await queryRunner.commitTransaction();
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }

      throw error;
    } finally {
      await queryRunner.release();
    }

    for (const notification of pendingNotifications) {
      try {
        await this.sendSamAssignedNotification(
          notification.request,
          notification.sam,
          notification.assessmentLayer,
        );
      } catch (error) {
        console.log(
          `Failed to send SAM assignment notification: requestId=${notification.request.id}, samId=${notification.sam.id}`,
          error.message,
        );
      }
    }

    return true;
  }

  //------------------------------
  async addSAMForDataMigration(
    data: UpdateLayerAddSAMsForDataMigrationDto,
  ): Promise<boolean> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      for (let i = 0; i < data.dataList.length; i++) {
        const element = data.dataList[i];

        const layer = await this.findOne({
          where: { id: element.layerId },
          relations: { assessmentRequest: true },
        });

        if (!layer) {
          throw new BadRequestException(
            this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
              args: { property: 'layer' },
            }),
          );
        }

        await this.assessmentTeamRepository.findAndDeleteTransactionable(
          {
            assessmentLayerId: element.layerId,
            memberId: Not(In(element.SAMIds)),
            isLead: true,
            isMember: false,
          },
          queryRunner,
        );

        for (let i = 0; i < element.SAMIds.length; i++) {
          const supervisorId = element.SAMIds[i];
          const groupMembership =
            await this.assessmentTeamRepository.findOneTransactionable(
              {
                where: {
                  memberId: supervisorId,
                  assessmentLayerId: element.layerId,
                  isLead: true,
                  isMember: false,
                },
              },
              queryRunner,
            );

          if (groupMembership) {
            continue;
          }

          await this.assessmentTeamRepository.saveTransactionable(
            {
              assessmentLayerId: element.layerId,
              memberId: supervisorId,
              isSAM: true,
              isLead: false,
              isMember: false,
            },
            queryRunner,
          );
        }
      }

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
  async addAuditors(
    data: UpdateAssessmentLayerAuditorsDto,
    member: Member,
    memberRoles: Role[],
  ): Promise<boolean> {
    const actions = await this.actionRepository.findAll({
      select: { id: true, name: true, process: { name: true } },
      relations: { process: true },
      where: { roles: { id: In(memberRoles.map((role) => role.id)) } },
    });

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    const pendingAuditorNotifications: Array<{
      auditor: Member;
      layerId: string;
    }> = [];

    let shouldSendAcceptedNotification = false;
    let request: AssessmentRequest | null = null;
    let layers: AssessmentLayer[] = [];

    try {
      layers = await this.findAll({
        where: {
          assessmentRequest: {
            assessmentLayers: { id: data.dataList[0].layerId },
          },
        },
        relations: {
          assessmentRequest: true,
          assessmentType: true,
        },
      });

      let stateTransition: State | undefined;

      for (const element of data.dataList) {
        if (
          actions.findIndex(
            (action) =>
              action.name === ActionEnum.SupervisedAssignAllTeamsAuditors &&
              action.process?.name === ProcessEnum.AssessmentLayer,
          ) === -1
        ) {
          const assessmentTeams = await this.assessmentTeamRepository.findAll({
            where: { isLead: true, memberId: member.id },
          });

          if (
            assessmentTeams.findIndex(
              (assessmentTeam) =>
                assessmentTeam.assessmentLayerId === element.layerId,
            ) === -1
          ) {
            throw new BadRequestException(
              this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
                args: { property: 'layer' },
              }),
            );
          }
        }

        const layer = layers.find((layer) => layer.id === element.layerId);

        if (!layer) {
          throw new BadRequestException(
            this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
              args: { property: 'layer' },
            }),
          );
        }

        const layerCurrentStateId = layer.stateId;

        await this.assessmentTeamRepository.findAndDeleteTransactionable(
          {
            assessmentLayerId: element.layerId,
            memberId: Not(In(element.auditorIds)),
            isLead: false,
            isMember: true,
          },
          queryRunner,
        );

        for (const auditorId of element.auditorIds) {
          const groupMembership =
            await this.assessmentTeamRepository.findOneTransactionable(
              {
                where: {
                  memberId: auditorId,
                  assessmentLayerId: element.layerId,
                  isLead: false,
                  isMember: true,
                },
              },
              queryRunner,
            );

          if (groupMembership) {
            continue;
          }

          const auditor = await this.memberRepository.findOne({
            where: { id: auditorId },
          });

          if (!auditor) {
            throw new BadRequestException(
              this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
                args: { property: 'Auditor member' },
              }),
            );
          }

          await this.assessmentTeamRepository.saveTransactionable(
            {
              assessmentLayerId: element.layerId,
              memberId: auditorId,
              isLead: false,
              isMember: true,
            },
            queryRunner,
          );

          pendingAuditorNotifications.push({
            auditor,
            layerId: layer.id,
          });
        }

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
            name: ActionEnum.SupervisedAssignAllTeamsAuditors,
            processId: process.id,
          },
        });

        if (!action) {
          throw new InternalServerErrorException(
            `action not found: name: ${ActionEnum.SupervisedAssignAllTeamsAuditors} _ processId: ${process.id}`,
          );
        }

        if (!stateTransition) {
          stateTransition = await this.stateTransitionService.getNextStatus({
            processId: process.id,
            actionId: action.id,
            currentStateId: layer.stateId,
          });
        }

        layer.stateId = stateTransition.id;

        await this.actionLogBufferService.flushToActionLog(
          {
            assessmentRequestId: layer.assessmentRequestId,
            assessmentLayerId: layer.id,
          },
          {
            userId: member.id,
            roleIds: memberRoles.map((r) => r.id),
            action: ActionEnum.SupervisedAssignAllTeamsAuditors,
            status: ActionLogStatusEnum.SUCCESS,
            assessmentRequestCurrentStateId:
              layer.assessmentRequest?.stateId ?? null,
            assessmentRequestNextStateId:
              layer.assessmentRequest?.stateId ?? null,
            assessmentLayerCurrentStateId: layerCurrentStateId,
            assessmentLayerNextStateId: stateTransition.id,
          },
          queryRunner,
        );
      }

      let allUpdated = true;

      for (const layer of layers) {
        if (stateTransition && layer.stateId !== stateTransition.id) {
          allUpdated = false;
          break;
        }
      }

      if (allUpdated) {
        const stateLayer = await this.statesRepository.findOne({
          where: {
            name: LayerStates.Onboarding,
            process: { name: ProcessEnum.AssessmentLayer },
          },
        });

        if (!stateLayer) {
          throw new InternalServerErrorException(
            `state not found: name: onboarding _ process: assessment layer`,
          );
        }

        for (const layer of layers) {
          layer.stateId = stateLayer.id;
        }

        const stateRequest = await this.statesRepository.findOne({
          where: {
            name: RequestStates.GroupReady,
            process: { name: ProcessEnum.AssessmentRequest },
          },
        });

        if (!stateRequest) {
          throw new InternalServerErrorException(
            `state not found: name: groupReady _ process: assessment request`,
          );
        }

        await queryRunner.manager.update(
          AssessmentRequest,
          {
            id: layers[0].assessmentRequestId,
          },
          { stateId: stateRequest.id },
        );

        await this.actionLogBufferService.flushToActionLog(
          {
            assessmentRequestId: layers[0].assessmentRequestId,
          },
          {
            userId: member.id,
            roleIds: memberRoles.map((r) => r.id),
            action: ActionEnum.SupervisedAssignAllTeamsAuditors,
            status: ActionLogStatusEnum.SUCCESS,
            assessmentRequestCurrentStateId:
              layers[0].assessmentRequest?.stateId ?? null,
            assessmentRequestNextStateId: stateRequest.id,
          },
          queryRunner,
        );

        shouldSendAcceptedNotification = true;
      }

      await queryRunner.manager.save(AssessmentLayer, layers);
      await queryRunner.commitTransaction();

      request = await this.assessmentRequestRepository.findOne({
        where: {
          id: layers[0].assessmentRequestId,
        },
        relations: {
          applicant: true,
          applicantManager: true,
          assessmentLayers: {
            assessmentType: true,
          },
          asset: true,
        },
      });

      if (!request) {
        throw new BadRequestException('Assessment request was not found');
      }
    } catch (error) {
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }

      throw error;
    } finally {
      await queryRunner.release();
    }

    try {
      if (shouldSendAcceptedNotification) {
        await this.sendAcceptedNotification(request);
      }

      for (const notification of pendingAuditorNotifications) {
        const layer = layers.find((item) => item.id === notification.layerId);

        if (!layer?.assessmentType?.description) {
          throw new Error('Assessment layer type was not found');
        }

        await this.sendAuditorAssignedNotification(
          request,
          notification.auditor,
          layer.assessmentType.description,
        );
      }
    } catch (error) {
      console.log(
        'Failed to send assessment auditor assignment notifications',
        error.message,
      );
    }

    return true;
  }

  //------------------------------
  async addAuditorsForDataMigration(
    data: UpdateLayerAuditorsForDataMigrationDto,
  ): Promise<boolean> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const layers = await this.findAll({
        where: {
          assessmentRequest: {
            assessmentLayers: { id: data.dataList[0].layerId },
          },
        },
        relations: { assessmentRequest: true },
      });

      for (let i = 0; i < data.dataList.length; i++) {
        const element = data.dataList[i];

        const assessmentTeams = await this.assessmentTeamRepository.findAll({
          where: { isLead: true, memberId: element.leadId },
        });

        if (
          assessmentTeams.findIndex(
            (assessmentTeam) =>
              assessmentTeam.assessmentLayerId === element.layerId,
          ) === -1
        ) {
          throw new BadRequestException(
            this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
              args: { property: 'layer' },
            }),
          );
        }

        const layer = layers.find((layer) => layer.id === element.layerId);

        if (!layer) {
          throw new BadRequestException(
            this.i18nService.t('messages.ERROR_NOT_FOUND_PROPERTY', {
              args: { property: 'layer' },
            }),
          );
        }

        await this.assessmentTeamRepository.findAndDeleteTransactionable(
          {
            assessmentLayerId: element.layerId,
            memberId: Not(In(element.auditorIds)),
            isLead: false,
            isMember: true,
          },
          queryRunner,
        );

        for (let i = 0; i < element.auditorIds.length; i++) {
          const auditorId = element.auditorIds[i];
          const groupMembership =
            await this.assessmentTeamRepository.findOneTransactionable(
              {
                where: {
                  memberId: auditorId,
                  assessmentLayerId: element.layerId,
                  isLead: false,
                  isMember: true,
                },
              },
              queryRunner,
            );

          if (groupMembership) {
            continue;
          }

          console.log({
            assessmentLayerId: element.layerId,
            memberId: auditorId,
            isLead: false,
            isMember: true,
          });

          await this.assessmentTeamRepository.saveTransactionable(
            {
              assessmentLayerId: element.layerId,
              memberId: auditorId,
              isLead: false,
              isMember: true,
            },
            queryRunner,
          );
        }
      }

      queryRunner.manager.save(AssessmentLayer, layers);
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
  async getLayerCartable(
    actions: Action[],
    member: Member,
    query: GetCartableDto,
    sortField: string,
    sortDirection: 'ASC' | 'DESC',
  ): Promise<[AssessmentLayer[], number]> {
    const { layerLastUpdatedAt, layerLastId: lastId } = query;
    const actionIds = actions
      .filter((a) => {
        if (
          a.name === ActionEnum.SupervisedAssignAllTeamsAuditors ||
          a.name === ActionEnum.ApprovedAssignSAM
        ) {
          return false;
        }

        if (
          a.name === ActionEnum.SAMAssignedAssignSAM ||
          a.name === ActionEnum.SAMAssignedAddSupervise ||
          a.name === ActionEnum.GroupReadyAssignAuditor
        ) {
          return false;
        }
        return true;
      })
      .map((a) => a.id);

    if (actionIds.length === 0) {
      return [[], 0];
    }

    const stateTransitions = await this.stateTransitionRepository.findAll({
      where: { actionId: In(actionIds) },
      select: { currentStateId: true },
    });

    const layerAssessmentFulfilledState = await this.statesRepository.findOne({
      where: { name: LayerStates.LayerAssessmentFulfilled },
    });

    const fulfilledStateId = layerAssessmentFulfilledState?.id;

    const allowedStateIds = stateTransitions
      .map((st) => st.currentStateId)
      .filter((id) => fulfilledStateId == null || id !== fulfilledStateId);

    if (allowedStateIds.length === 0) {
      return [[], 0];
    }

    const qb = this.assessmentLayerRepository
      .createQueryBuilder('layer')
      .leftJoinAndSelect('layer.state', 'state')
      .leftJoinAndSelect('layer.assessmentType', 'assessmentType')
      .leftJoinAndSelect('layer.assessmentTeams', 'assessmentTeams')
      .leftJoinAndSelect('layer.assessmentRequest', 'assessmentRequest')
      .leftJoinAndSelect('assessmentRequest.state', 'requestState')
      .leftJoinAndSelect('assessmentRequest.asset', 'asset')
      .leftJoinAndSelect('assessmentRequest.environment', 'environment');

    const hasReadAccess = actions.some(
      (action) =>
        action.name === ActionEnum.Read &&
        action.process?.name === ProcessEnum.AssessmentLayer,
    );

    qb.where(
      new Brackets((eligibleLayers) => {
        eligibleLayers.where(
          new Brackets((eligible) => {
            eligible.where('layer.stateId IN (:...allowedStateIds)', {
              allowedStateIds: [...new Set(allowedStateIds)],
            });

            if (!hasReadAccess) {
              eligible.andWhere(
                '(assessmentTeams.memberId = :memberId OR assessmentRequest.applicantId = :memberId OR assessmentRequest.applicantManagerId = :memberId)',
                {
                  memberId: member.id,
                },
              );
            }
          }),
        );

        if (
          actions.findIndex((action) => action.name == 'approved_assignSAM') !==
          -1
        ) {
          eligibleLayers.orWhere(
            '("state"."name" = \'approved\' AND "assessmentTeams"."memberId" = :memberId)',
            {
              memberId: member.id,
            },
          );
        }

        if (
          actions.findIndex(
            (action) => action.name == 'SAM_assigned_add_supervise',
          ) !== -1
        ) {
          eligibleLayers.orWhere(
            '("state"."name" = \'SAM assigned\' AND "assessmentTeams"."memberId" = :memberId)',
            {
              memberId: member.id,
            },
          );
        }
      }),
    );

    if (query.title) {
      qb.andWhere('asset.title ILIKE :title', {
        title: `%${query.title}%`,
      });
    }

    if (query.requestNumber) {
      qb.andWhere('assessmentRequest.requestNumber ILIKE :requestNumber', {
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

    if (query.baseline) {
      qb.andWhere(
        'COALESCE(assessmentRequest.assetToAuditBaseline, asset.baseline) ILIKE :baseline',
        { baseline: `%${query.baseline}%` },
      );
    }

    const layersCount = await qb.getCount();

    if (layerLastUpdatedAt && lastId) {
      qb.andWhere(
        `(layer.${sortField} < :updatedAt OR (layer.${sortField} = :updatedAt AND layer.id < :lastId))`,
        {
          updatedAt: new Date(layerLastUpdatedAt),
          lastId: lastId,
        },
      );
    }

    qb.orderBy(`layer.${sortField}`, sortDirection)
      .addOrderBy('layer.id', sortDirection)
      .take(20);

    return [await qb.getMany(), layersCount];
  }

  async getOneAssessmentLayerQueryBuilder(
    layerId: string,
    memberRoles: Role[],
    memberId: string,
    includeDetails = true,
  ) {
    const actions = await this.actionRepository.findAll({
      select: { id: true, name: true, process: { name: true } },
      relations: ['process'],
      where: {
        roles: { id: In(memberRoles.map((memberRole) => memberRole.id)) },
      },
    });

    const hasReadAccess = actions.some(
      (action) =>
        action.name === ActionEnum.Read &&
        action.process?.name === ProcessEnum.AssessmentLayer,
    );

    const query = this.assessmentLayerRepository
      .createQueryBuilder('layer')
      .leftJoinAndSelect('layer.assessmentRequest', 'request')
      .leftJoinAndSelect('request.asset', 'asset')
      .leftJoinAndSelect('layer.assessmentType', 'assessmentType')
      .leftJoinAndSelect('layer.state', 'state')
      .leftJoinAndSelect('layer.assessmentTeams', 'assessmentTeams')
      .leftJoinAndSelect('assessmentTeams.member', 'member')
      .where('layer.id = :layerId', { layerId });

    if (includeDetails) {
      query
        .leftJoinAndSelect('request.requestSpecContents', 'requestSpecContents')
        .leftJoinAndSelect('request.testcaseContents', 'testcaseContents')
        .leftJoinAndSelect(
          'requestSpecContents.requestSpecItem',
          'requestSpecItem',
        )
        .leftJoinAndSelect(
          'requestSpecItem.assessmentType',
          'requestSpecItemAssessmentType',
        )
        .leftJoinAndSelect('request.environment', 'environment')
        .leftJoinAndSelect(
          'testcaseContents.testcaseRemediates',
          'testcaseRemediates',
        )
        .leftJoinAndSelect('testcaseContents.testcaseItem', 'testcaseItem')
        .leftJoinAndSelect('testcaseItem.testcaseGroup', 'testcaseGroup');
    }

    if (!hasReadAccess) {
      const isInternal = memberRoles.some(
        (role) => role.category === CategoryEnum.INTERNAL,
      );

      if (isInternal) {
        const isSupervisor = memberRoles.some((role) =>
          role.name.includes('supervisor'),
        );
        const isSAM = memberRoles.some((role) => role.name.includes('SAM'));

        if (isSAM) {
          query.andWhere(
            '(assessmentTeams.memberId = :memberId AND assessmentTeams.isSAM = true)',
            { memberId: memberId },
          );
        } else if (isSupervisor) {
          query.andWhere(
            '(assessmentTeams.memberId = :memberId AND assessmentTeams.isLead = true)',
            { memberId: memberId },
          );
        } else {
          query.andWhere(
            '(assessmentTeams.memberId = :memberId AND assessmentTeams.isLead = false)',
            { memberId: memberId },
          );
        }
      } else {
        const teams =
          await this.groupMembershipRepository.getUserTeamMembers(memberId);

        const isApplicantManager = memberRoles.some(
          (role) => role.name === 'applicant manager',
        );
        if (isApplicantManager) {
          if (teams.length > 0) {
            query.andWhere(
              '(request.applicantManagerId = :memberId OR request.applicantId IN (:...teams))',
              { memberId: memberId, teams },
            );
          } else {
            query.andWhere('request.applicantManagerId = :memberId', {
              memberId: memberId,
            });
          }
        } else if (memberRoles.some((role) => role.name === 'applicant')) {
          // An applicant can read their own request even without a team.
          query.andWhere(
            teams.length > 0
              ? '(request.applicantId = :memberId OR request.applicantId IN (:...teams))'
              : 'request.applicantId = :memberId',
            { memberId, ...(teams.length > 0 ? { teams } : {}) },
          );
        } else {
          if (teams.length > 0) {
            query.andWhere('request.applicantId IN (:...teams)', { teams });
          } else {
            return null;
          }
        }
      }
    }

    return query.getOne();
  }

  async getUsersLayers(
    query: FindAllAssessmentLayersQueryDto,
    member: Member,
    memberRoles: Role[],
    actions: Action[],
  ) {
    const hasReadAccess = actions.some(
      (action) =>
        action.name === ActionEnum.Read &&
        action.process?.name === ProcessEnum.AssessmentRequest,
    );

    const allowedSortFields: ('updatedAt' | 'id' | 'createdAt')[] = [
      'updatedAt',
      'id',
      'createdAt',
    ];
    const allowedDirections: ('ASC' | 'DESC')[] = ['ASC', 'DESC'];

    const sortField: 'updatedAt' | 'id' | 'createdAt' =
      query.orderBy && allowedSortFields.includes(query.orderBy)
        ? query.orderBy
        : 'updatedAt';
    const sortDirection: 'ASC' | 'DESC' =
      query.orderDirection && allowedDirections.includes(query.orderDirection)
        ? query.orderDirection
        : 'DESC';

    const queryBuilder = this.assessmentLayerRepository
      .createQueryBuilder('assessmentLayer')
      .leftJoinAndSelect(
        'assessmentLayer.assessmentRequest',
        'assessmentRequest',
      )
      .leftJoinAndSelect('assessmentLayer.state', 'state')
      .leftJoinAndSelect('assessmentLayer.assessmentType', 'assessmentType')
      .leftJoinAndSelect('assessmentLayer.assessmentTeams', 'assessmentTeams')
      .leftJoinAndSelect('assessmentRequest.environment', 'environment')
      .leftJoinAndSelect('assessmentRequest.asset', 'asset');

    if (!hasReadAccess) {
      const isSupervisor = memberRoles.some((role) =>
        role.name.includes('supervisor'),
      );

      if (isSupervisor) {
        queryBuilder.andWhere(
          '(assessmentTeams.memberId = :memberId AND assessmentTeams.isLead = true)',
          { memberId: member.id },
        );
      } else {
        queryBuilder.andWhere(
          '(assessmentTeams.memberId = :memberId AND assessmentTeams.isLead = false)',
          { memberId: member.id },
        );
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
      queryBuilder.andWhere('assessmentLayer.stateId = :stateId', {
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

    if (query.requestNumber) {
      queryBuilder.andWhere(
        'assessmentRequest.requestNumber ILIKE :requestNumber',
        {
          requestNumber: `%${query.requestNumber}%`,
        },
      );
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

    queryBuilder.orderBy(`assessmentLayer.${sortField}`, sortDirection);

    queryBuilder.skip(query.skip).take(query.take);

    return queryBuilder.getManyAndCount();
  }

  //------------------------------
  async getAccessibleLayerIds(
    member: Member,
    memberRoles: Role[],
    actions: Action[],
    accessibleRequestIds: string[],
  ): Promise<string[]> {
    const hasReadAccess = actions.some(
      (action) =>
        action.name === ActionEnum.Read &&
        action.process?.name === ProcessEnum.AssessmentRequest,
    );

    const qb = this.assessmentLayerRepository
      .createQueryBuilder('assessmentLayer')
      .select('assessmentLayer.id', 'id')
      .distinct(true)
      .leftJoin('assessmentLayer.assessmentTeams', 'assessmentTeams')
      .where('assessmentLayer.deletedAt IS NULL');

    if (!hasReadAccess) {
      const isSupervisor = memberRoles.some((role) =>
        role.name.includes('supervisor'),
      );

      const teamCondition = isSupervisor
        ? '(assessmentTeams.memberId = :memberId AND assessmentTeams.isLead = true)'
        : '(assessmentTeams.memberId = :memberId AND assessmentTeams.isLead = false)';

      if (accessibleRequestIds.length > 0) {
        qb.andWhere(
          `(${teamCondition} OR assessmentLayer.assessmentRequestId IN (:...accessibleRequestIds))`,
          {
            memberId: member.id,
            accessibleRequestIds,
          },
        );
      } else {
        qb.andWhere(teamCondition, { memberId: member.id });
      }
    }

    const rows = await qb.getRawMany<{ id: string }>();
    return rows.map((row) => row.id);
  }

  //------------------------------
  private async sendAcceptedNotification(
    request: AssessmentRequest,
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_ACCEPTED',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;

    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request accepted notification event type was not found',
      );
    }

    // const applicantEmail = `${request.applicant?.username}@isc.co.ir`;
    // const applicantManagerEmail = `${request.applicantManager?.username}@isc.co.ir`;

    const applicantEmail = `k_hayrapetian@isc.co.ir`;
    const applicantManagerEmail = `m_bazzaz@isc.co.ir`;

    const assessmentLayers = [
      ...new Set(
        (request.assessmentLayers ?? [])
          .map((layer) => layer.assessmentType?.description)
          .filter((description): description is string => Boolean(description)),
      ),
    ];

    if (!assessmentLayers.length) {
      throw new BadRequestException(
        'Assessment types were not found for this assessment request',
      );
    }

    const formattedAssessmentLayers =
      assessmentLayers.length === 1
        ? assessmentLayers[0]
        : `${assessmentLayers.slice(0, -1).join(', ')} / ${assessmentLayers[assessmentLayers.length - 1]}`;

    const acceptanceDateTime = request.updatedAt ?? new Date();
    const timestamp = this.formatJalaliDateTime(acceptanceDateTime);

    await this.notificationService.sendNotification({
      sourceId: request.id,
      eventTypeId: notificationEvent.id,
      identifier: request.id,
      data: {
        Email: {
          To: [...new Set([applicantEmail, applicantManagerEmail])],
        },
        Template_Data: {
          RequestNumber: request.requestNumber,
          ...assetData(request),
          // The exported HTML and required schema use different spellings.
          AcceptionDateTime: timestamp,
          AccpetionDateTime: timestamp,
          AssessmentLayers: formattedAssessmentLayers,
        },
      },
      scheduledAt: acceptanceDateTime.toISOString(),
      maxRetryCount: 3,
    });
  }

  //------------------------------
  private async sendSamAssignedNotification(
    request: AssessmentRequest,
    sam: Member,
    assessmentLayer: string,
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_SAM_ASSIGNED',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;

    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request SAM assigned notification event type was not found',
      );
    }

    const applicantName = [
      request.applicant!.firstName,
      request.applicant!.lastName,
    ]
      .filter(Boolean)
      .join(' ');

    // const samEmail = `${sam.username}@isc.co.ir`;
    const samEmail = 'k_hayrapetian@isc.co.ir';
    const submissionDateTime = request.createdAt ?? new Date();

    await this.notificationService.sendNotification({
      sourceId: request.id,
      eventTypeId: notificationEvent.id,
      identifier: request.id,
      data: {
        Email: {
          To: [samEmail],
        },
        Template_Data: {
          RequestNumber: request.requestNumber,
          AssessmentLayer: assessmentLayer,
          AssetName: request.asset?.title,
          AssetBaseline: request.assetToAuditBaseline,
          ApplicantName: applicantName,
          Applicant: {
            OrganizationUnit: request.applicant!.departmentName,
          },
          SubmissionDateTime: this.formatJalaliDateTime(submissionDateTime),
        },
      },
      scheduledAt: new Date().toISOString(),
      maxRetryCount: 3,
    });
  }

  //------------------------------
  private async sendSupervisorAssignedNotification(
    request: AssessmentRequest,
    supervisor: Member,
    assessmentLayer: string,
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_SUPERVISOR_ASSIGNED',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;

    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request Supervisor assigned notification event type was not found',
      );
    }

    if (!request.applicant) {
      throw new BadRequestException(
        'Assessment request applicant was not found',
      );
    }

    const applicantName = [
      request.applicant.firstName,
      request.applicant.lastName,
    ]
      .filter(Boolean)
      .join(' ');

    // const supervisorEmail = `${supervisor.username}@isc.co.ir`;
    const supervisorEmail = 'k_hayrapetian@isc.co.ir';
    const submissionDateTime = request.createdAt ?? new Date();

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
          ApplicantName: applicantName,
          Applicant: {
            OrganizationUnit: request.applicant.departmentName,
          },
          SubmissionDateTime: this.formatJalaliDateTime(submissionDateTime),
        },
      },
      scheduledAt: new Date().toISOString(),
      maxRetryCount: 3,
    });
  }

  //------------------------------
  private async sendAuditorAssignedNotification(
    request: AssessmentRequest,
    auditor: Member,
    assessmentLayer: string,
  ): Promise<void> {
    if (!this.notificationService.isEnabled()) {
      return;
    }

    const eventType =
      await this.notificationService.getEventType<NotificationEvent>({
        code: 'ASSESSMENT_REQUEST_AUDITOR_ASSIGNED',
        skip: 0,
        take: 10,
      });

    const notificationEvent = eventType.data;

    if (!notificationEvent?.id) {
      throw new BadRequestException(
        'Assessment request Auditor assigned notification event type was not found',
      );
    }

    if (!request.applicant) {
      throw new BadRequestException(
        'Assessment request applicant was not found',
      );
    }

    const applicantName = [
      request.applicant.firstName,
      request.applicant.lastName,
    ]
      .filter(Boolean)
      .join(' ');

    // const auditorEmail = `${auditor.username}@isc.co.ir`;
    const auditorEmail = 'k_hayrapetian@isc.co.ir';
    const submissionDateTime = request.createdAt ?? new Date();

    await this.notificationService.sendNotification({
      sourceId: request.id,
      eventTypeId: notificationEvent.id,
      identifier: request.id,
      data: {
        Email: {
          To: [auditorEmail],
        },
        Template_Data: {
          RequestNumber: request.requestNumber,
          AssessmentLayer: assessmentLayer,
          AssetName: request.asset?.title,
          AssetBaseline: request.assetToAuditBaseline,
          ApplicantName: applicantName,
          Applicant: {
            OrganizationUnit: request.applicant.departmentName,
          },
          SubmissionDateTime: this.formatJalaliDateTime(submissionDateTime),
        },
      },
      scheduledAt: new Date().toISOString(),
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
}
