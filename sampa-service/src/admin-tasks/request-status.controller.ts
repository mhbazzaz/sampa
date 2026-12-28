import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiOperation,
  ApiPropertyOptional,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { AdminGuard } from 'src/common/guards/admin.guard';
import { responseGenerator } from 'src/common/helpers/response-generator';
import {
  RequestLayerLookupDto,
  RequestLayerLookupService,
} from './request-layer-lookup.service';

export class RequestStatusQueryDto extends RequestLayerLookupDto {
  @ApiPropertyOptional({ type: Number, minimum: 1, maximum: 100, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  take?: number;
}

@ApiTags('AdminTasks')
@UseGuards(AdminGuard)
@Controller('admin-tasks')
export class RequestStatusController {
  constructor(private readonly lookup: RequestLayerLookupService) {}

  @Get('request-status')
  @ApiOperation({
    summary: 'Show request statuses and responsible roles for each layer',
    description:
      'Use exactly one filter. A layer ID returns its parent request with all layers. ' +
      'Each layer lists the distinct roles with available workflow actions. ' +
      'An empty list means there are no roles for the current state.',
  })
  @ApiQuery({
    name: 'requestId',
    required: false,
    format: 'uuid',
    type: String,
  })
  @ApiQuery({
    name: 'requestNumber',
    required: false,
    type: String,
    description: 'Exact request number',
  })
  @ApiQuery({ name: 'layerId', required: false, format: 'uuid', type: String })
  @ApiQuery({
    name: 'assetName',
    required: false,
    type: String,
    description: 'Case-insensitive partial asset title',
  })
  @ApiQuery({
    name: 'skip',
    required: false,
    type: Number,
    description: 'Number of requests to skip',
  })
  async find(@Query() query: RequestStatusQueryDto) {
    const { requests, take, hasMore } = await this.lookup.find(
      query,
      query.take,
    );
    return responseGenerator({
      message: 'successful',
      data: {
        take,
        hasMore,
        requests: requests.map(
          ({ id, requestNumber, assetName, status, layers }) => ({
            requestId: id,
            requestNumber,
            assetName,
            status,
            layers: layers.map((layer) => ({
              layerId: layer.id,
              type: layer.type,
              status: layer.status,
              actionRoles: [...new Set(layer.actions.map(({ role }) => role))],
            })),
          }),
        ),
      },
    });
  }
}
