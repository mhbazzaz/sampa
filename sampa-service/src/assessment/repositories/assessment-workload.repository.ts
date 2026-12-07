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

interface WorkloadLayer {
  layerId: string;
  layerName: string;
  layerState: string;
  assignedAt: string;
  firstActivityAt: string | null;
  lastActivityAt: string | null;
  activityCount: number;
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
        WHERE team."deletedAt" IS NULL AND team."isMember" AND NOT team."isLead"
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
      workload AS (
        SELECT
          person.id AS "memberId", person."firstName", person."lastName",
          request.id AS "requestId", request."requestNumber",
          layer.id AS "layerId", kind.name AS "layerName", layer_state.name AS "layerState",
          assignments."assignedAt",
          activity."firstActivityAt", activity."lastActivityAt", activity."activityCount"
        FROM assignments
        JOIN member person ON person.id = assignments."memberId" AND person."deletedAt" IS NULL
        JOIN assessment_layer layer ON layer.id = assignments."assessmentLayerId" AND layer."deletedAt" IS NULL
        JOIN assessment_request request ON request.id = layer."assessmentRequestId" AND request."deletedAt" IS NULL
        JOIN assessment_type kind ON kind.id = layer."assessmentTypeId" AND kind."deletedAt" IS NULL
        JOIN state layer_state ON layer_state.id = layer."stateId" AND layer_state."deletedAt" IS NULL
        JOIN state request_state ON request_state.id = request."stateId" AND request_state."deletedAt" IS NULL
        CROSS JOIN LATERAL (
          SELECT MIN(log."createdAt") AS "firstActivityAt",
                 MAX(log."createdAt") AS "lastActivityAt",
                 COUNT(*)::int AS "activityCount"
          FROM action_log log
          WHERE log."assessmentRequestId" = request.id
            AND log."assessmentLayerId" = layer.id
            AND log."userId" = person.id
            AND log."deletedAt" IS NULL AND log.status = $10
            AND ($8::timestamptz IS NULL OR log."createdAt" >= $8::timestamptz)
            AND ($9::timestamptz IS NULL OR log."createdAt" <= $9::timestamptz)
        ) activity
        WHERE layer_state.name <> ALL($4::text[])
          AND request_state.name <> ALL($5::text[])
          AND ($7::uuid IS NULL OR request.id = $7)
          AND (($8::timestamptz IS NULL AND $9::timestamptz IS NULL) OR activity."activityCount" > 0)
      ),
      request_groups AS (
        SELECT
          "memberId", "firstName", "lastName", "requestId", "requestNumber",
          COUNT(*)::int AS "layerCount",
          COUNT(*) FILTER (WHERE "activityCount" > 0) AS "layersWithActivity",
          SUM("activityCount") AS "activityCount",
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
