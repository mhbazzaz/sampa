import { Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminGuard } from 'src/common/guards/admin.guard';
import { responseGenerator } from 'src/common/helpers/response-generator';
import { AdminTasksService } from './admin-tasks.service';
import {
  FindAllRequestStatusQueryDto,
  RequestLayerLookupDto,
} from './dto/input/find-all-request-status-query.dto';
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
    summary: 'Get Request Status And Layer Action Roles',
    description:
      'Filter by exactly one of requestId, requestNumber, layerId or assetName. A layer ID returns its parent request with all layers.',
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
  @ApiOperation({ summary: 'Find current request and layer action owners' })
  @Get('request-layer-lookup')
  async requestLayerLookup(@Query() query: RequestLayerLookupDto) {
    const result = await this.requestLayerLookupService.find(query);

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
