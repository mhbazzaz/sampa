import { BadRequestException, Injectable } from '@nestjs/common';
import {
  Any,
  DataSource,
  EntityManager,
  FindOptionsWhere,
  ILike,
  In,
} from 'typeorm';
import { AssessmentRequest } from 'src/assessment/entities/assessment-request.entity';
import { AssessmentLayer } from 'src/assessment/entities/assessment-layer.entity';
import { AssessmentType } from 'src/assessment/entities/assessment-type.entity';
import { Group } from 'src/group/entities/group.entity';
import { ActionEnum } from 'src/common/enums/action.enum';
import { BindingType } from 'src/common/enums/binding-type.enum';
import { Member } from 'src/member/entities/member.entity';
import { Role } from 'src/role/entities/role.entity';
import { StateTransition } from 'src/state-transition/entities/state-transition.entity';
import { State } from 'src/states/entities/state.entity';
import { FindAllRequestStatusQueryDto } from './dto/input/find-all-request-status-query.dto';

const filters = ['requestNumber', 'assetName', 'layerId', 'requestId'] as const;
// Administrative overrides are available even when no decision is pending.
const overrides = new Set<string>([
  ActionEnum.CancelRequest,
  ActionEnum.ClosedReopen,
  ActionEnum.LayerAssessmentFulfilledReinstate,
]);
type PageRequest = AssessmentRequest & { assetId: string | null };
type WorkflowRole = Pick<Role, 'id' | 'name'>;
type Duty = { action: string; role: WorkflowRole };

function requestFilter(
  query: FindAllRequestStatusQueryDto,
): FindOptionsWhere<AssessmentRequest> {
  const keys = filters.filter((key) => query[key] !== undefined);
  if (!keys.length) return {};
  const key = keys[0];
  const value = query[key]?.trim();
  if (keys.length !== 1 || !value) {
    throw new BadRequestException(
      'Provide at most one non-empty requestNumber, assetName, layerId or requestId.',
    );
  }
  switch (key) {
    case 'requestNumber':
      return { requestNumber: value };
    case 'requestId':
      return { id: value };
    case 'layerId':
      return { assessmentLayers: { id: value } };
    case 'assetName':
      return {
        asset: { title: ILike('%' + value.replace(/[\\%_]/g, '\\$&') + '%') },
      };
  }
}

function teamPositions(type: AssessmentType, role: WorkflowRole) {
  const legacy = (suffix: string) =>
    !type.deletedAt && role.name === type.name + ' ' + suffix;
  return {
    isSAM: legacy('SAM'),
    isLead:
      legacy('supervisor') || type.teamLeadRole?.some((r) => r.id === role.id),
    isMember:
      legacy('auditor') || type.teamMemberRole?.some((r) => r.id === role.id),
  };
}

function groupUsers(group: Group, role: WorkflowRole) {
  const configured = group.roles?.some((r) => r.id === role.id);
  return (group.groupMembership ?? [])
    .filter((m) => {
      if (role.name === 'applicant') return m.isMember;
      if (role.name === 'applicant manager') return m.isLead;
      return configured && (m.isMember || m.isLead);
    })
    .map((m) => m.userId);
}

@Injectable()
export class RequestLayerLookupService {
  constructor(private readonly db: DataSource) {}

  //------------------------------
  async findAllRequestStatus(query: FindAllRequestStatusQueryDto) {
    const { take = 20 } = query;
    const where = requestFilter(query);
    return this.db.transaction('REPEATABLE READ', async (manager) => {
      const matches = (await manager
        .createQueryBuilder(AssessmentRequest, 'request')
        .loadRelationIdAndMap('request.assetId', 'request.asset')
        .setFindOptions({
          where,
          relations: { asset: true },
          order: { createdAt: 'DESC', id: 'ASC' },
          skip: query.skip ?? 0,
          take: take + 1,
        })
        .getMany()) as PageRequest[];
      const page = matches.slice(0, take);
      const requests = page.length
        ? await this.describeRequests(manager, page)
        : [];
      return { requests, hasMore: matches.length > take, take };
    });
  }

  private async describeRequests(manager: EntityManager, page: PageRequest[]) {
    const layers = await manager.find(AssessmentLayer, {
      where: { assessmentRequestId: In(page.map((r) => r.id)) },
      select: {
        id: true,
        assessmentRequestId: true,
        assessmentTypeId: true,
        stateId: true,
        assessmentType: { id: true, name: true },
        assessmentTeams: {
          id: true,
          memberId: true,
          isSAM: true,
          isLead: true,
          isMember: true,
        },
      },
      relations: { assessmentType: true, assessmentTeams: true },
      order: { assessmentType: { name: 'ASC' }, id: 'ASC' },
    });
    const types = await manager.find(AssessmentType, {
      select: {
        id: true,
        name: true,
        deletedAt: true,
        teamLeadRole: { id: true },
        teamMemberRole: { id: true },
      },
      withDeleted: true,
      relations: { teamLeadRole: true, teamMemberRole: true },
    });
    const groups = await manager.find(Group, {
      where: [
        { archived: false, id: In(page.map((r) => r.groupId).filter(Boolean)) },
        {
          archived: false,
          bindingType: BindingType.AssetBased,
          assetId: In(
            page.filter((r) => !r.groupId && r.assetId).map((r) => r.assetId),
          ),
        },
      ],
      select: {
        id: true,
        assetId: true,
        bindingType: true,
        roles: { id: true },
        groupMembership: {
          id: true,
          userId: true,
          isLead: true,
          isMember: true,
        },
      },
      relations: { groupMembership: true, roles: true },
    });
    const stateIds = [
      ...new Set([...page, ...layers].map((item) => item.stateId)),
    ];
    const states = await manager.find(State, {
      where: { id: In(stateIds) },
      select: { id: true, name: true },
      withDeleted: true,
    });
    const status = new Map(states.map((s) => [s.id, s.name]));
    const duties = await this.loadDuties(manager, stateIds);
    const candidateIds = new Set(
      [
        ...page.flatMap((r) => [r.applicantManagerId, r.cisoId]),
        ...groups.flatMap((g) =>
          (g.groupMembership ?? []).map((m) => m.userId),
        ),
        ...layers.flatMap((l) =>
          (l.assessmentTeams ?? []).map((t) => t.memberId),
        ),
      ].filter(Boolean),
    );
    const membersByRole = await this.loadMembersByRole(manager, [
      ...candidateIds,
    ]);
    const typesByRole = new Map<
      string,
      Map<string, ReturnType<typeof teamPositions>>
    >();
    for (const byRole of duties.values()) {
      for (const { role } of byRole) {
        if (typesByRole.has(role.id)) continue;
        const applicable = new Map<string, ReturnType<typeof teamPositions>>();
        typesByRole.set(role.id, applicable);
        // Applicant assignments come exclusively from the request group's members.
        if (role.name === 'applicant') continue;
        for (const type of types) {
          const positions = teamPositions(type, role);
          if (positions.isSAM || positions.isLead || positions.isMember)
            applicable.set(type.id, positions);
        }
      }
    }

    return page.map((request) => {
      const requestLayers = layers.filter(
        (l) => l.assessmentRequestId === request.id,
      );
      const requestGroups = groups.filter((g) =>
        request.groupId
          ? g.id === request.groupId
          : request.assetId != null &&
            g.bindingType === BindingType.AssetBased &&
            g.assetId === request.assetId &&
            g.groupMembership?.some(
              (m) =>
                m.userId === request.applicantId && (m.isLead || m.isMember),
            ),
      );
      const direct = new Map([
        ['applicant manager', request.applicantManagerId],
        ['ciso', request.cisoId],
      ]);

      function actions(stateId: string, scope: AssessmentLayer[]) {
        return (duties.get(stateId) ?? []).flatMap(({ action, role }) => {
          const applicable = typesByRole.get(role.id)!;
          if (
            applicable.size &&
            !scope.some((l) => applicable.has(l.assessmentTypeId))
          )
            return [];
          // A group membership alone does not assign a team position on a layer.
          const assigned = new Set<string>(
            applicable.size
              ? []
              : requestGroups.flatMap((g) => groupUsers(g, role)),
          );
          const directId = direct.get(role.name);
          if (directId) assigned.add(directId);
          for (const layer of scope) {
            const positions = applicable.get(layer.assessmentTypeId);
            if (!positions) continue;
            for (const team of layer.assessmentTeams ?? []) {
              if (
                (positions.isSAM && team.isSAM) ||
                (positions.isLead && team.isLead) ||
                (positions.isMember && team.isMember)
              )
                assigned.add(team.memberId);
            }
          }
          const users = (membersByRole.get(role.id) ?? []).filter((m) =>
            assigned.has(m.id),
          );
          return [{ action, role: role.name, users }];
        });
      }
      return {
        requestId: request.id,
        requestNumber: request.requestNumber,
        assetName: request.asset?.title ?? null,
        status: status.get(request.stateId) ?? null,
        actions: actions(request.stateId, requestLayers),
        layers: requestLayers.map((layer) => {
          const layerActions = actions(layer.stateId, [layer]);
          return {
            layerId: layer.id,
            type: layer.assessmentType?.name ?? null,
            status: status.get(layer.stateId) ?? null,
            actionRoles: [...new Set(layerActions.map(({ role }) => role))],
            actions: layerActions,
          };
        }),
      };
    });
  }

  private async loadDuties(manager: EntityManager, stateIds: string[]) {
    const rows = await manager
      .createQueryBuilder(StateTransition, 'transition')
      .innerJoin('transition.action', 'action')
      .innerJoin('action.roles', 'role')
      .select('transition.currentStateId', 'stateId')
      .addSelect('transition.nextStateId', 'nextStateId')
      .addSelect('action.name', 'action')
      .addSelect('role.id', 'roleId')
      .addSelect('role.name', 'roleName')
      .where({ currentStateId: In(stateIds) })
      .distinct(true)
      .orderBy('action.name', 'ASC')
      .addOrderBy('role.name', 'ASC')
      .getRawMany<{
        stateId: string;
        nextStateId: string;
        action: string;
        roleId: string;
        roleName: string;
      }>();
    const duties = new Map<string, Duty[]>();
    for (const { stateId, nextStateId, action, roleId, roleName } of rows) {
      if (stateId === nextStateId || overrides.has(action)) continue;
      const entries = duties.get(stateId) ?? [];
      if (
        entries.some(
          (entry) => entry.action === action && entry.role.id === roleId,
        )
      )
        continue;
      entries.push({ action, role: { id: roleId, name: roleName } });
      duties.set(stateId, entries);
    }
    return duties;
  }

  private async loadMembersByRole(
    manager: EntityManager,
    candidateIds: string[],
  ) {
    const members = await manager.find(Member, {
      where: { id: Any(candidateIds), isActive: true, isEnable: true },
      select: {
        id: true,
        username: true,
        firstName: true,
        lastName: true,
        roles: { id: true },
      },
      relations: { roles: true },
      order: { username: 'ASC', id: 'ASC' },
    });
    const membersByRole = new Map<
      string,
      Pick<Member, 'id' | 'username' | 'firstName' | 'lastName'>[]
    >();
    for (const { id, username, firstName, lastName, roles } of members) {
      for (const role of roles ?? []) {
        const users = membersByRole.get(role.id) ?? [];
        users.push({ id, username, firstName, lastName });
        membersByRole.set(role.id, users);
      }
    }

    return membersByRole;
  }
}
