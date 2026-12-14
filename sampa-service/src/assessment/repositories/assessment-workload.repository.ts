import { BadRequestException, Injectable } from '@nestjs/common';
import { ActionLogStatusEnum } from 'src/common/enums/action-log.enum';
import { LayerStates } from 'src/common/enums/layer-states.enum';
import { RequestStates } from 'src/common/enums/request-states.enum';
import { DataSource } from 'typeorm';
import { AssessmentWorkloadFilterDto } from '../dto/input/assessment-workload-filter.dto';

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
  elapsedHours: number;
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
  elapsedHours: number;
  actions: WorkloadAction[];
  periods: {
    receivedAt: string;
    completedAt: string;
    receivedAction: string | null;
    completedAction: string;
    elapsedHours: number;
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
    elapsedHours: number;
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

@Injectable()
export class AssessmentWorkloadRepository {
  constructor(private readonly dataSource: DataSource) {}

  async findReport(
    viewer: WorkloadViewer,
    filters: AssessmentWorkloadFilterDto,
  ): Promise<WorkloadReport> {
    const [report] = await this.dataSource.query<
      Array<WorkloadReport & { invalidRange: boolean }>
    >(
      `
      WITH assignments AS (
        SELECT team."memberId", team."assessmentLayerId", MIN(team."createdAt") AS "assignedAt"
        FROM assessment_team team
        WHERE team."deletedAt" IS NULL AND team."isMember" AND NOT team."isLead" AND NOT team."isSAM"
          AND team."memberId" <> $1
          AND ($6::uuid IS NULL OR team."memberId" = $6)
          AND EXISTS (
            SELECT 1
            FROM assessment_team manager
            WHERE manager."assessmentLayerId" = team."assessmentLayerId"
              AND manager."memberId" = $1 AND manager."deletedAt" IS NULL
              AND (($2::boolean AND manager."isSAM") OR ($3::boolean AND manager."isLead"))
          )
        GROUP BY team."memberId", team."assessmentLayerId"
      ),
      -- Keep all actors and both sides of the report window until handoffs are paired.
      handoffs AS (
        SELECT log.id, log."assessmentRequestId", log."assessmentLayerId", log."userId",
               log.action, log."createdAt", following.name AS "nextState", following.name = ANY($13::text[]) AS incoming
        FROM action_log log
        JOIN state prior ON prior.id = log."assessmentLayerCurrentStateId"
        JOIN state following ON following.id = log."assessmentLayerNextStateId"
        WHERE log."deletedAt" IS NULL AND log.status = $10
          AND log."assessmentLayerId" IN (SELECT "assessmentLayerId" FROM assignments)
          AND ($7::uuid IS NULL OR log."assessmentRequestId" = $7)
          AND (prior.name = ANY($13::text[])) <> (following.name = ANY($13::text[]))

      ),
      paired AS (
        SELECT handoffs.*,
               LAG(incoming) OVER timeline AS "wasIncoming",
               LAG("createdAt") OVER timeline AS "receivedAt",
               LAG(action) OVER timeline AS "receivedAction"
        FROM handoffs
        WINDOW timeline AS (
          PARTITION BY "assessmentRequestId", "assessmentLayerId" ORDER BY "createdAt", id
        )
      ),
      periods AS (
        SELECT paired."userId", paired."assessmentLayerId", paired."assessmentRequestId",
               paired."receivedAt", paired."createdAt" AS "completedAt",
               paired."receivedAction", paired.action AS "completedAction",
               ROUND(EXTRACT(EPOCH FROM
                 LEAST(paired."createdAt", $9::timestamptz) -
                 GREATEST(paired."receivedAt", $8::timestamptz)
               )::numeric / 3600, 6) AS "elapsedHours"
        FROM paired
        JOIN assignments a ON a."memberId" = paired."userId"
          AND a."assessmentLayerId" = paired."assessmentLayerId"
          AND a."assignedAt" <= paired."receivedAt"
        WHERE paired."wasIncoming" AND NOT paired.incoming AND paired.action IS NOT NULL
          AND paired."nextState" <> $14
          AND ($8::timestamptz IS NULL OR paired."createdAt" >= $8)
          AND ($9::timestamptz IS NULL OR paired."receivedAt" < $9)
      ),
      credited AS (
        SELECT "userId", "assessmentLayerId", "assessmentRequestId",
               SUM("elapsedHours") AS "elapsedHours",
               jsonb_agg(
                 to_jsonb(periods) - ARRAY['userId', 'assessmentLayerId', 'assessmentRequestId']
                 ORDER BY "receivedAt"
               ) AS periods
        FROM periods
        GROUP BY "userId", "assessmentLayerId", "assessmentRequestId"
      ),
      workload AS (
        SELECT
          person.id AS "memberId", person."firstName", person."lastName",
          request.id AS "requestId", request."requestNumber",
          layer.id AS "layerId", kind.name AS "layerName", layer_state.name AS "layerState",
          assignments."assignedAt",
          activity."firstActivityAt", activity."lastActivityAt", activity."activityCount",
          activity."actionCount", activity.actions,
          COALESCE(credited."elapsedHours", 0) AS "elapsedHours",
          COALESCE(credited.periods, '[]'::jsonb) AS periods
        FROM assignments
        JOIN member person ON person.id = assignments."memberId" AND person."deletedAt" IS NULL
        JOIN assessment_layer layer ON layer.id = assignments."assessmentLayerId" AND layer."deletedAt" IS NULL
        JOIN assessment_request request ON request.id = layer."assessmentRequestId" AND request."deletedAt" IS NULL
        JOIN assessment_type kind ON kind.id = layer."assessmentTypeId" AND kind."deletedAt" IS NULL
        JOIN state layer_state ON layer_state.id = layer."stateId" AND layer_state."deletedAt" IS NULL
        JOIN state request_state ON request_state.id = request."stateId" AND request_state."deletedAt" IS NULL
        LEFT JOIN credited ON credited."userId" = person.id
          AND credited."assessmentLayerId" = layer.id
          AND credited."assessmentRequestId" = request.id
        CROSS JOIN LATERAL (
          SELECT
            MIN(events."firstActionAt") AS "firstActivityAt",
            MAX(events."lastActionAt") AS "lastActivityAt",
            COALESCE(SUM(events.count), 0)::int AS "activityCount",
            COALESCE(SUM(events.count) FILTER (WHERE events.action IS NOT NULL), 0)::int AS "actionCount",
            COALESCE(jsonb_agg(
              to_jsonb(events) ORDER BY events."lastActionAt" DESC, events.action
            ) FILTER (WHERE events.action IS NOT NULL), '[]'::jsonb) AS actions
          FROM (
            SELECT log.action, COUNT(*)::int AS count,
                   MIN(log."createdAt") AS "firstActionAt",
                   MAX(log."createdAt") AS "lastActionAt",
                   COALESCE((
                     SELECT SUM(p."elapsedHours") FROM periods p
                     WHERE p."userId" = person.id AND p."assessmentLayerId" = layer.id
                       AND p."assessmentRequestId" = request.id AND p."completedAction" = log.action
                   ), 0) AS "elapsedHours"
            FROM action_log log
            WHERE log."assessmentRequestId" = request.id
              AND log."assessmentLayerId" = layer.id
              AND log."userId" = person.id
              AND log."deletedAt" IS NULL AND log.status = $10
              AND ($8::timestamptz IS NULL OR log."createdAt" >= $8::timestamptz)
              AND ($9::timestamptz IS NULL OR log."createdAt" <= $9::timestamptz)
            GROUP BY log.action
          ) events
        ) activity
        WHERE layer_state.name <> ALL($4::text[])
          AND request_state.name <> ALL($5::text[])
          AND ($7::uuid IS NULL OR request.id = $7)
          AND (($8::timestamptz IS NULL AND $9::timestamptz IS NULL) OR activity."activityCount" > 0 OR credited."elapsedHours" > 0)
      ),
      request_groups AS (
        SELECT
          "memberId", "firstName", "lastName", "requestId", "requestNumber",
          COUNT(*)::int AS "layerCount",
          COUNT(*) FILTER (WHERE "activityCount" > 0) AS "layersWithActivity",
          SUM("activityCount") AS "activityCount",
          SUM("actionCount") AS "actionCount",
          SUM("elapsedHours") AS "elapsedHours",
          MIN("firstActivityAt") AS "firstActivityAt",
          MAX("lastActivityAt") AS "lastActivityAt",
          jsonb_agg(
            to_jsonb(workload) - ARRAY['memberId', 'firstName', 'lastName', 'requestId', 'requestNumber']
            ORDER BY "lastActivityAt" DESC NULLS LAST, "assignedAt" DESC, "layerId"
          ) AS layers
        FROM workload
        GROUP BY "memberId", "firstName", "lastName", "requestId", "requestNumber"
      ),
      member_groups AS (
        SELECT
          "memberId", "firstName", "lastName",
          MAX("lastActivityAt") AS "lastActivityAt",
          jsonb_build_object(
            'requestCount', COUNT(*),
            'layerCount', SUM("layerCount"),
            'layersWithActivity', SUM("layersWithActivity"),
            'layersWithoutActivity', SUM("layerCount" - "layersWithActivity"),
            'activityCount', SUM("activityCount"),
            'actionCount', SUM("actionCount"),
            'elapsedHours', COALESCE(SUM("elapsedHours"), 0),
            'firstActivityAt', MIN("firstActivityAt"),
            'lastActivityAt', MAX("lastActivityAt")
          ) AS analytics,
          jsonb_agg(
            jsonb_build_object(
              'requestId', "requestId",
              'requestNumber', "requestNumber",
              'layers', layers
            )
            ORDER BY "lastActivityAt" DESC NULLS LAST, "requestNumber", "requestId"
          ) AS requests
        FROM request_groups
        GROUP BY "memberId", "firstName", "lastName"
      ),
      page AS (
        SELECT *
        FROM member_groups
        ORDER BY "lastActivityAt" DESC NULLS LAST, "memberId"
        LIMIT $11 OFFSET $12
      )
      SELECT
        COALESCE((
          SELECT jsonb_agg(to_jsonb(page) - 'lastActivityAt' ORDER BY "lastActivityAt" DESC NULLS LAST, "memberId")
          FROM page
        ), '[]'::jsonb) AS data,
        (SELECT COUNT(*)::int FROM member_groups) AS count,
        COALESCE($8::timestamptz > $9::timestamptz, false) AS "invalidRange"
      `,
      [
        viewer.memberId,
        viewer.isSAM,
        viewer.isSupervisor,
        [
          LayerStates.LayerClosure,
          LayerStates.LayerCancelled,
          LayerStates.LayerAssessmentFulfilled,
        ],
        [RequestStates.Closed, RequestStates.Cancelled],
        filters.memberId ?? null,
        filters.requestId ?? null,
        filters.from ?? null,
        filters.to ?? null,
        ActionLogStatusEnum.SUCCESS,
        filters.take,
        filters.skip,
        [
          LayerStates.GroupReady,
          LayerStates.Onboarding,
          LayerStates.PendingLayerTestcases,
          LayerStates.LayerReEvaluationRequested,
        ],
        LayerStates.LayerCancelled,
      ],
    );
    if (report.invalidRange) {
      throw new BadRequestException(
        'تاریخ شروع باید قبل از تاریخ پایان یا برابر با آن باشد.',
      );
    }
    return { data: report.data, count: report.count };
  }
}
