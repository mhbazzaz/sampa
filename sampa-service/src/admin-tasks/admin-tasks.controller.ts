import { Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminGuard } from 'src/common/guards/admin.guard';
import { responseGenerator } from 'src/common/helpers/response-generator';
import { AdminTasksService } from './admin-tasks.service';
import { FindAllRequestStatusQueryDto } from './dto/input/find-all-request-status-query.dto';
import { RequestLayerLookupService } from './request-layer-lookup.service';

@ApiTags('AdminTasks')
@UseGuards(AdminGuard)
@Controller('admin-tasks')
export class AdminTasksController {
  constructor(
    private readonly adminTasksService: AdminTasksService,
    private readonly requestLayerLookupService: RequestLayerLookupService,
  ) {}

  //------------------------------
  @ApiOperation({
    summary: 'Get Request And Layer Status, Actions And Assigned Users',
    description:
      'Lists all requests by page. Optionally filter by one of requestId, requestNumber, layerId or assetName. A layer ID returns its parent request with all layers. Each action lists the role and active assigned users. An empty users array means no matching assignee was found.',
  })
  @Get('request-status')
  async findAllRequestStatus(@Query() query: FindAllRequestStatusQueryDto) {
    const result =
      await this.requestLayerLookupService.findAllRequestStatus(query);

    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: result,
    });
  }

  //------------------------------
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
