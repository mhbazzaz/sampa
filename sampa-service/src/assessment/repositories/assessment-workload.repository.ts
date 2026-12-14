import { BadRequestException, Injectable } from '@nestjs/common';
import { ActionLog } from 'src/action-log/entities/action-log.entity';
import { ActionLogStatusEnum } from 'src/common/enums/action-log.enum';
import { LayerStates } from 'src/common/enums/layer-states.enum';
import { RequestStates } from 'src/common/enums/request-states.enum';
import { DataSource } from 'typeorm';
import { AssessmentWorkloadFilterDto } from '../dto/input/assessment-workload-filter.dto';
import { AssessmentTeam } from '../entities/assessment-team.entity';

interface WorkloadViewer {
  memberId: string;
  isSAM: boolean;
  isSupervisor: boolean;
}

interface WorkloadAction {
  action: string;
  count: number;
  firstActionAt: string;
  lastActionAt: string;
  elapsedMinutes: number;
}

interface WorkloadLayer {
  layerId: string;
  layerName: string;
  layerState: string;
  assignedAt: string;
  firstActivityAt: string | null;
  lastActivityAt: string | null;
  activityCount: number;
  actionCount: number;
  elapsedMinutes: number;
  actions: WorkloadAction[];
  periods: {
    receivedAt: string;
    completedAt: string;
    receivedAction: string | null;
    completedAction: string;
    elapsedMinutes: number;
  }[];
}

interface WorkloadMember {
  memberId: string;
  firstName: string | null;
  lastName: string | null;
  analytics: {
    requestCount: number;
    layerCount: number;
    layersWithActivity: number;
    layersWithoutActivity: number;
    activityCount: number;
    actionCount: number;
    elapsedMinutes: number;
    firstActivityAt: string | null;
    lastActivityAt: string | null;
  };
  requests: {
    requestId: string;
    requestNumber: string;
    layers: WorkloadLayer[];
  }[];
}

export interface WorkloadReport {
  data: WorkloadMember[];
  count: number;
}

type LayerRow = Omit<WorkloadLayer, 'actionCount' | 'actions'> & {
  actions: Omit<WorkloadAction, 'elapsedMinutes'>[];
  requestId: string;
  requestNumber: string;
};

interface MemberRow extends Pick<
  WorkloadMember,
  'memberId' | 'firstName' | 'lastName'
> {
  layers: LayerRow[];
  firstActivityAt: string | null;
  lastActivityAt: string | null;
  elapsedMinutes: number;
}

@Injectable()
export class AssessmentWorkloadRepository {
  constructor(private readonly dataSource: DataSource) {}

  async findReport(
    viewer: WorkloadViewer,
    filters: AssessmentWorkloadFilterDto,
  ): Promise<WorkloadReport> {
    const page = this.memberPage(filters);
    const members = this.pageLayers();
    const report = await this.dataSource
      .createQueryBuilder()
      .addCommonTableExpression(
        this.assignments(viewer, filters),
        'assignments',
      )
      .addCommonTableExpression(this.handoffs(), 'handoffs')
      .addCommonTableExpression(this.periods(filters), 'periods')
      .addCommonTableExpression(this.actions(filters), 'action_groups')
      .addCommonTableExpression(this.layers(filters), 'report_layers')
      .addCommonTableExpression(page, 'member_page')
      .addCommonTableExpression(members, 'report_members')
      .from('report_members', 'm')
      .select(
        `COALESCE(jsonb_agg(m ORDER BY m."lastActivityAt" DESC NULLS LAST, m."memberId"), '[]')`,
        'data',
      )
      .addSelect(
        (q) =>
          q
            .select('COUNT(DISTINCT l."memberId")::int')
            .from('report_layers', 'l'),
        'count',
      )
      .addSelect(
        'CAST(:from AS timestamptz) > CAST(:to AS timestamptz)',
        'invalidRange',
      )
      .setParameters({ from: filters.from ?? null, to: filters.to ?? null })
      .getRawOne<{
        data: MemberRow[];
        count: number;
        invalidRange: boolean | null;
      }>();

    if (!report) return { data: [], count: 0 };
    if (report.invalidRange) {
      throw new BadRequestException(
        'تاریخ شروع باید قبل از تاریخ پایان یا برابر با آن باشد.',
      );
    }
    return {
      data: report.data.map((row) => this.toMember(row)),
      count: report.count,
    };
  }

  private memberPage(filters: AssessmentWorkloadFilterDto) {
    return this.dataSource
      .createQueryBuilder()
      .from('report_layers', 'item')
      .select('item."memberId"', 'memberId')
      .addSelect('MIN(item."firstActivityAt")', 'firstActivityAt')
      .addSelect('MAX(item."lastActivityAt")', 'lastActivityAt')
      .addSelect('SUM(item."elapsedMinutes")', 'elapsedMinutes')
      .groupBy('item."memberId"')
      .orderBy('MAX(item."lastActivityAt")', 'DESC', 'NULLS LAST')
      .addOrderBy('item."memberId"')
      .limit(filters.take)
      .offset(filters.skip);
  }

  private pageLayers() {
    return this.dataSource
      .createQueryBuilder()
      .from('member_page', 'page')
      .innerJoin('report_layers', 'item', 'item."memberId" = page."memberId"')
      .select('page.*')
      .addSelect('item."firstName"', 'firstName')
      .addSelect('item."lastName"', 'lastName')
      .addSelect(
        `jsonb_agg(to_jsonb(item) - ARRAY['requestLatest','firstName','lastName','memberId'] ORDER BY
        item."requestLatest" DESC NULLS LAST, item."requestNumber", item."requestId",
        item."lastActivityAt" DESC NULLS LAST, item."assignedAt" DESC, item."layerId")`,
        'layers',
      )
      .groupBy(
        'item."firstName", item."lastName", page."memberId", page."firstActivityAt", page."lastActivityAt", page."elapsedMinutes"',
      );
  }

  private assignments(
    viewer: WorkloadViewer,
    filters: AssessmentWorkloadFilterDto,
  ) {
    const query = this.dataSource
      .getRepository(AssessmentTeam)
      .createQueryBuilder('team')
      .innerJoin(
        AssessmentTeam,
        'manager',
        'manager.assessmentLayerId = team.assessmentLayerId AND manager.memberId = :viewerId',
        { viewerId: viewer.memberId },
      )
      .innerJoin('team.member', 'person')
      .innerJoin('team.assessmentLayer', 'layer')
      .innerJoin('layer.assessmentRequest', 'request')
      .innerJoin('layer.assessmentType', 'kind')
      .innerJoin('layer.state', 'layerState')
      .innerJoin('request.state', 'requestState')
      .where('team.isMember AND NOT team.isLead AND NOT team.isSAM')
      .andWhere('team.memberId <> :viewerId')
      .andWhere(
        '((:isSAM AND manager.isSAM) OR (:isSupervisor AND manager.isLead))',
        { isSAM: viewer.isSAM, isSupervisor: viewer.isSupervisor },
      )
      .andWhere('layerState.name NOT IN (:...excludedLayers)', {
        excludedLayers: [
          LayerStates.LayerClosure,
          LayerStates.LayerCancelled,
          LayerStates.LayerAssessmentFulfilled,
        ],
      })
      .andWhere('requestState.name NOT IN (:...excludedRequests)', {
        excludedRequests: [RequestStates.Closed, RequestStates.Cancelled],
      })
      .select('person.id', 'memberId')
      .addSelect('person.firstName', 'firstName')
      .addSelect('person.lastName', 'lastName')
      .addSelect('request.id', 'requestId')
      .addSelect('request.requestNumber', 'requestNumber')
      .addSelect('layer.id', 'layerId')
      .addSelect('kind.name', 'layerName')
      .addSelect('layerState.name', 'layerState')
      .addSelect('MIN(team.createdAt)', 'assignedAt')
      .groupBy(
        'person.id, person.firstName, person.lastName, request.id, request.requestNumber, layer.id, kind.name, layerState.name',
      );
    if (filters.memberId)
      query.andWhere('team.memberId = :memberId', {
        memberId: filters.memberId,
      });
    if (filters.requestId)
      query.andWhere('request.id = :requestId', {
        requestId: filters.requestId,
      });
    return query;
  }

  private successfulLogs() {
    return this.dataSource
      .getRepository(ActionLog)
      .createQueryBuilder('log')
      .where('log.status = :success', { success: ActionLogStatusEnum.SUCCESS });
  }

  // Pair transitions across all actors before applying the reporting window.
  private handoffs() {
    const incoming = 'following.name = ANY(:auditorStates)';
    const timeline =
      '(PARTITION BY log.assessmentRequestId, log.assessmentLayerId ORDER BY log.createdAt, log.id)';
    return this.successfulLogs()
      .withDeleted() // Historical state names remain valid even after soft deletion.
      .innerJoin('log.assessmentLayerCurrentState', 'prior')
      .innerJoin('log.assessmentLayerNextState', 'following')
      .andWhere('log.deletedAt IS NULL')
      .andWhere('log.assessmentLayerId IN (SELECT "layerId" FROM assignments)')
      .andWhere(`(prior.name = ANY(:auditorStates)) <> (${incoming})`, {
        auditorStates: [
          LayerStates.GroupReady,
          LayerStates.Onboarding,
          LayerStates.PendingLayerTestcases,
          LayerStates.LayerReEvaluationRequested,
        ],
      })
      .select('log.userId', 'memberId')
      .addSelect('log.assessmentLayerId', 'layerId')
      .addSelect('log.assessmentRequestId', 'requestId')
      .addSelect('log.action', 'completedAction')
      .addSelect('log.createdAt', 'completedAt')
      .addSelect('following.name', 'nextState')
      .addSelect(incoming, 'incoming')
      .addSelect(
        `LAG(CASE WHEN ${incoming} THEN log.createdAt END) OVER ${timeline}`,
        'receivedAt',
      )
      .addSelect(`LAG(log.action) OVER ${timeline}`, 'receivedAction');
  }

  private periods(filters: AssessmentWorkloadFilterDto) {
    const query = this.dataSource
      .createQueryBuilder()
      .from('handoffs', 'h')
      .innerJoin(
        'assignments',
        'a',
        'a."memberId" = h."memberId" AND a."layerId" = h."layerId" AND a."requestId" = h."requestId"',
      )
      .where('a."assignedAt" <= h."receivedAt"')
      .andWhere('NOT h.incoming AND h."completedAction" IS NOT NULL')
      .andWhere('h."nextState" <> :cancelled', {
        cancelled: LayerStates.LayerCancelled,
      })
      .select(
        'h."memberId", h."layerId", h."receivedAt", h."completedAt", h."receivedAction", h."completedAction"',
      )
      .addSelect(
        `ROUND(EXTRACT(EPOCH FROM
          LEAST(h."completedAt", CAST(:to AS timestamptz)) -
          GREATEST(h."receivedAt", CAST(:from AS timestamptz))
        )::numeric / 60, 6)`,
        'elapsedMinutes',
      );
    if (filters.from) query.andWhere('h."completedAt" >= :from');
    if (filters.to) query.andWhere('h."receivedAt" < :to');
    return query;
  }

  private actions(filters: AssessmentWorkloadFilterDto) {
    const query = this.successfulLogs()
      .innerJoin(
        'assignments',
        'a',
        'a."memberId" = log.userId AND a."layerId" = log.assessmentLayerId AND a."requestId" = log.assessmentRequestId',
      )
      .select('log.userId', 'memberId')
      .addSelect('log.assessmentLayerId', 'layerId')
      .addSelect('log.action', 'action')
      .addSelect('COUNT(*)::int', 'count')
      .addSelect('MIN(log.createdAt)', 'firstActionAt')
      .addSelect('MAX(log.createdAt)', 'lastActionAt')
      .groupBy('log.userId, log.assessmentLayerId, log.action');
    if (filters.from) query.andWhere('log.createdAt >= :from');
    if (filters.to) query.andWhere('log.createdAt <= :to');
    return query;
  }

  private layers(filters: AssessmentWorkloadFilterDto) {
    const query = this.dataSource.createQueryBuilder().from('assignments', 'a');
    const activity = query
      .subQuery()
      .from('action_groups', 'g')
      .select('g."memberId", g."layerId"')
      .addSelect('MIN(g."firstActionAt")', 'firstActivityAt')
      .addSelect('MAX(g."lastActionAt")', 'lastActivityAt')
      .addSelect('SUM(g.count)', 'activityCount')
      .addSelect(
        `jsonb_agg(to_jsonb(g) - 'memberId' - 'layerId' ORDER BY g."lastActionAt" DESC, g.action) FILTER (WHERE g.action IS NOT NULL)`,
        'actions',
      )
      .groupBy('g."memberId", g."layerId"');
    const credit = query
      .subQuery()
      .from('periods', 'p')
      .select('p."memberId", p."layerId"')
      .addSelect('SUM(p."elapsedMinutes")', 'elapsedMinutes')
      .addSelect(
        `jsonb_agg(to_jsonb(p) - 'memberId' - 'layerId' ORDER BY p."receivedAt")`,
        'periods',
      )
      .groupBy('p."memberId", p."layerId"');
    query
      .leftJoin(
        () => activity,
        'events',
        'events."memberId" = a."memberId" AND events."layerId" = a."layerId"',
      )
      .leftJoin(
        () => credit,
        'minutes',
        'minutes."memberId" = a."memberId" AND minutes."layerId" = a."layerId"',
      )
      .select('a.*, events."firstActivityAt", events."lastActivityAt"')
      .addSelect('COALESCE(events."activityCount",0)', 'activityCount')
      .addSelect("COALESCE(events.actions,'[]')", 'actions')
      .addSelect("COALESCE(minutes.periods,'[]')", 'periods')
      .addSelect('COALESCE(minutes."elapsedMinutes",0)', 'elapsedMinutes')
      .addSelect(
        'MAX(events."lastActivityAt") OVER (PARTITION BY a."memberId", a."requestId")',
        'requestLatest',
      );
    if (filters.from || filters.to)
      query.where('events."activityCount" > 0 OR minutes."elapsedMinutes" > 0');
    return query;
  }

  private toMember(row: MemberRow): WorkloadMember {
    const { memberId, firstName, lastName } = row;
    const requests = new Map<string, WorkloadMember['requests'][number]>();
    let layersWithActivity = 0;
    let activityCount = 0;
    let actionCount = 0;
    for (const item of row.layers) {
      const { requestId, requestNumber, actions, ...layer } = item;
      const request = requests.get(requestId) ?? {
        requestId,
        requestNumber,
        layers: [] as WorkloadLayer[],
      };
      const count = actions.reduce((sum, action) => sum + action.count, 0);
      request.layers.push({
        ...layer,
        actionCount: count,
        actions: this.actionMinutes(actions, layer.periods),
      });
      requests.set(requestId, request);
      if (item.activityCount) layersWithActivity++;
      activityCount += item.activityCount;
      actionCount += count;
    }
    return {
      memberId,
      firstName,
      lastName,
      requests: [...requests.values()],
      analytics: {
        requestCount: requests.size,
        layerCount: row.layers.length,
        layersWithActivity,
        layersWithoutActivity: row.layers.length - layersWithActivity,
        activityCount,
        actionCount,
        elapsedMinutes: row.elapsedMinutes,
        firstActivityAt: row.firstActivityAt,
        lastActivityAt: row.lastActivityAt,
      },
    };
  }

  private actionMinutes(
    actions: LayerRow['actions'],
    periods: WorkloadLayer['periods'],
  ): WorkloadAction[] {
    // Sum integer millionths to match the six decimal places of each period.
    const minutes = new Map<string, number>();
    for (const period of periods) {
      const key = period.completedAction;
      minutes.set(
        key,
        (minutes.get(key) ?? 0) + Math.round(period.elapsedMinutes * 1e6),
      );
    }
    return actions.map((action) => ({
      ...action,
      elapsedMinutes: (minutes.get(action.action) ?? 0) / 1e6,
    }));
  }
}
