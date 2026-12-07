import { Controller, Post, UseGuards } from '@nestjs/common';
import { AdminTasksService } from './admin-tasks.service';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminGuard } from 'src/common/guards/admin.guard';
import { responseGenerator } from 'src/common/helpers/response-generator';

@ApiTags('AdminTasks')
@UseGuards(AdminGuard)
@Controller('admin-tasks')
export class AdminTasksController {
  constructor(private adminTasksService: AdminTasksService) {}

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
