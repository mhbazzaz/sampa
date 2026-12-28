import {
  RequestLayerLookupDto,
  RequestLayerLookupService,
} from './request-layer-lookup.service';
import { Controller, Get, Query, Post, UseGuards } from '@nestjs/common';
import { AdminTasksService } from './admin-tasks.service';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminGuard } from 'src/common/guards/admin.guard';
import { responseGenerator } from 'src/common/helpers/response-generator';

@ApiTags('AdminTasks')
@UseGuards(AdminGuard)
@Controller('admin-tasks')
export class AdminTasksController {
  constructor(
    private adminTasksService: AdminTasksService,
    private lookup: RequestLayerLookupService,
  ) {}

  @Get('request-layer-lookup')
  @ApiOperation({
    summary: 'Find current request and layer action owners',
    description:
      'Supply exactly one of requestNumber, assetName, layerId or requestId. ' +
      'Returns up to 20 requests with their statuses and layers. Each layer lists ' +
      'distinct actionRoles for its current status, including roles with no assigned user. ' +
      'Use skip to fetch the next page when hasMore is true.',
  })
  async requestLayerLookup(@Query() query: RequestLayerLookupDto) {
    return responseGenerator({
      message: 'successful',
      data: await this.lookup.find(query),
    });
  }

  @ApiOperation({ summary: 'Backfill Assets' })
  @Post('backfill-assets')
  async backfillAssets() {
    const result = await this.adminTasksService.backfillAssets();

    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: result,
    });
  }
}
