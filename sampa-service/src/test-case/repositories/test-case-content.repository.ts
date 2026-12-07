import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { I18nService } from 'nestjs-i18n';
import { AbstractRepository } from 'src/database/abstract.repository';
import { DataSource, Repository } from 'typeorm';
import { TestcaseContent } from '../entities/testcase-content.entity';
import { ITestCaseItemCriticalitySummary } from 'src/common/interfaces';

@Injectable()
export class TestcaseContentRepository extends AbstractRepository<TestcaseContent> {
  constructor(
    @InjectRepository(TestcaseContent)
    private testcaseContentRepository: Repository<TestcaseContent>,
    private i18nService: I18nService,
    private dataSource: DataSource,
  ) {
    super(testcaseContentRepository, i18nService);
  }

  async getLatestLayerCriticalityCounts(layerId: string) {
    const [result] = await this.dataSource.query<
      ITestCaseItemCriticalitySummary[]
    >(
      `
      WITH LatestContents AS (
        SELECT
          tc.id,
          tc."testcaseItemId",
          tc.criticality,
          tc.status,
          ROW_NUMBER() OVER (
            PARTITION BY tc."testcaseItemId"
            ORDER BY tc."createdAt" DESC, tc.id DESC
          ) AS rn
        FROM assessment_layer al
        INNER JOIN testcase_group tg
          ON tg."assessmentTypeId" = al."assessmentTypeId"
        INNER JOIN testcase_item ti
          ON ti."testcaseGroupId" = tg.id
        INNER JOIN testcase_content tc
          ON tc."testcaseItemId" = ti.id
          AND tc."assessmentRequestId" = al."assessmentRequestId"
        WHERE al.id = $1
      )
 
      SELECT
        COUNT(*) FILTER (
          WHERE criticality = 'blocker'
        ) AS "blockerCount",
        COUNT(*) FILTER (
          WHERE criticality = 'high'
        ) AS "highCount",
        COUNT(*) FILTER (
          WHERE criticality = 'medium'
        ) AS "mediumCount",
        COUNT(*) FILTER (
          WHERE criticality = 'low'
        ) AS "lowCount",
        COUNT(*) FILTER (
          WHERE status = 'notApplicable'
        ) AS "notApplicableCount"
      FROM LatestContents
      WHERE rn = 1;
    `,
      [layerId],
    );

    return result;
  }
}
