import {
  Logger,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { AssetToAudit } from 'src/asset/entities/asset-to-audit.entity';
import { IAssetVersion } from 'src/common/interfaces';
import { HttpService } from 'src/http/http.service';
import { DataSource, IsNull } from 'typeorm';

@Injectable()
export class AdminTasksService {
  private logger = new Logger(AdminTasksService.name);

  constructor(
    private dataSource: DataSource,
    private httpService: HttpService,
  ) {}

  async backfillAssets() {
    this.logger.verbose('Starting asset fields backfill...');

    try {
      const assets = await this.dataSource.getRepository(AssetToAudit).find({
        where: {
          accountableId: IsNull(),
          responsibleId: IsNull(),
        },
        select: ['id', 'baseline', 'referenceId'],
      });

      if (!assets.length) {
        this.logger.verbose('No assets found requiring backfill');

        return {
          message: 'No assets found requiring backfill',
          total: 0,
          updated: 0,
          skipped: 0,
        };
      }

      const updates: Partial<AssetToAudit>[] = [];
      let skipped = 0;

      for (const asset of assets) {
        const { id, baseline, referenceId } = asset;

        if (!baseline || !referenceId) {
          skipped++;
          continue;
        }

        const assetVersion = await this.httpService.getAssetVersionByBaseline(
          baseline,
          referenceId,
        );

        if (!assetVersion) {
          skipped++;
          continue;
        }

        updates.push({ id, ...this.mapAssetData(assetVersion) });
      }

      if (updates.length) {
        await this.dataSource.transaction(async (manager) => {
          await manager.getRepository(AssetToAudit).save(updates);
        });
      }

      const response = {
        message: 'Asset fields backfill completed successfully',
        total: assets.length,
        updated: updates.length,
        skipped,
      };

      this.logger.verbose(JSON.stringify(response));

      return response;
    } catch (error) {
      this.logger.verbose(`Error in backfill assets`, error);
      throw new InternalServerErrorException(error);
    }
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
}
