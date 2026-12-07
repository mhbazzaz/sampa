import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminGuard } from 'src/common/guards/admin.guard';
import { responseGenerator } from 'src/common/helpers/response-generator';
import { ModifyPatchRequestBodyInterceptors } from 'src/common/interceptors/modify-patch-request-body.interceptor';
import { CreateEventCategoryDto } from './dto/request/create-event-category.dto';
import { FindFilteredEventCategoryDto } from './dto/request/find-filtered-category.dto';
import { UpdateEventCategoryDto } from './dto/request/update-event-category.dto';
import { EventCategoryService } from './event-category.service';

@ApiTags('Admin | Event-Category')
// @ApiBearerAuth('adminAccessToken')
// @UseGuards(AdminGuard)
@Controller('admin/event-category')
export class EventCategoryController {
  constructor(private readonly eventCategoryService: EventCategoryService) {}

  //------------------------------
  @ApiOperation({ summary: 'Create Event Category' })
  @Post()
  async create(@Body() data: CreateEventCategoryDto) {
    const result = await this.eventCategoryService.create(data);
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: result,
    });
  }

  //------------------------------
  @ApiOperation({ summary: 'Get All Event Category' })
  @Get()
  async findAllAdminScope(@Query() query: FindFilteredEventCategoryDto) {
    const data = await this.eventCategoryService.findAllPagination(query);
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: { data: data[0], count: data[1] },
    });
  }

  //------------------------------
  @ApiOperation({ summary: 'Get One Event Category' })
  @Get(':id')
  async findOne(@Param('id') id: string) {
    const result = await this.eventCategoryService.findOne({ where: { id } });
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: result,
    });
  }

  //------------------------------
  @ApiOperation({ summary: 'Update Event Category' })
  @UseInterceptors(ModifyPatchRequestBodyInterceptors)
  @Patch(':id')
  async update(@Param('id') id: string, @Body() data: UpdateEventCategoryDto) {
    const result = await this.eventCategoryService.update({ id }, data);
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: [result],
    });
  }

  //----------------------------------
  @ApiOperation({ summary: 'Remove Event Category by ID' })
  @Delete(':id')
  async remove(@Param('id') id: string) {
    return await this.eventCategoryService.remove(id);
  }
}
