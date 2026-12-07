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
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { AdminGuard } from 'src/common/guards/admin.guard';
import { InternalCommunicationGuard } from 'src/common/guards/internal-communication.guard';
import { UserGuard } from 'src/common/guards/user.guard';
import { responseGenerator } from 'src/common/helpers/response-generator';
import { ModifyPatchRequestBodyInterceptors } from 'src/common/interceptors/modify-patch-request-body.interceptor';
import { BulkCreateEventsDto } from './dto/request/create-event.dto';
import { FindAllAccessibleEventQueryDto } from './dto/request/find-all-event-dashboard.dto';
import { FindAllExecutionHistoryQueryDto } from './dto/request/find-all-event-execution-history-query.dto';
import { FindAllEventQueryDto } from './dto/request/find-all-event-query.dto';
import { UpdateEventDto } from './dto/request/update-event.dto';
import { EventService } from './event.service';

@Controller('event')
export class EventController {
  constructor(private readonly eventService: EventService) {}

  //------------------------------
  @ApiTags('Event')
  @ApiOperation({ summary: 'Create Event Or Events' })
  // @ApiHeader({ name: 'x-internal-communication-token' })
  // @UseGuards(InternalCommunicationGuard)
  @Post()
  async create(
    @Body()
    data: BulkCreateEventsDto,
  ) {
    const result = await this.eventService.create(data);
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: result,
    });
  }

  //------------------------------
  @ApiTags('Event')
  @ApiOperation({ summary: 'Get All Filtered Events' })
  // @ApiBearerAuth('accessToken')
  // @UseGuards(UserGuard)
  @Get()
  async findAll(@Query() query: FindAllEventQueryDto) {
    const data = await this.eventService.findAllPagination(query);
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: { data: data[0], count: data[1] },
    });
  }

  //------------------------------
  @ApiTags('Event')
  @ApiOperation({ summary: 'Get All Accessible Filtered Events' })
  // @ApiHeader({ name: 'x-internal-communication-token' })
  // @UseGuards(InternalCommunicationGuard)
  @Get('accessible')
  async findAllAccessibleEvents(
    @Query() query: FindAllAccessibleEventQueryDto,
  ) {
    const data = await this.eventService.findAllAccessibleEvents(query);
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: { data: data[0], count: data[1] },
    });
  }

  //------------------------------
  @ApiTags('Admin | Event')
  @ApiOperation({ summary: 'Get All Events With Execution Histories' })
  // @ApiBearerAuth('adminAccessToken')
  // @UseGuards(AdminGuard)
  @Get('admin/event/execution-history')
  async findAllAdminScope(@Query() query: FindAllExecutionHistoryQueryDto) {
    const data = await this.eventService.findAllWithExecutionHistories(query);
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: { data: data[0], count: data[1] },
    });
  }

  //------------------------------
  @ApiTags('Event')
  @ApiOperation({ summary: 'Get One Event' })
  // @ApiBearerAuth('accessToken')
  // @UseGuards(UserGuard)
  @Get(':id')
  async findOne(@Param('id') id: string) {
    const result = await this.eventService.findOne({ where: { id } });
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: result,
    });
  }

  //------------------------------
  @ApiTags('Event')
  @ApiOperation({ summary: 'Update Event' })
  // @ApiBearerAuth('accessToken')
  // @UseGuards(UserGuard)
  @UseInterceptors(ModifyPatchRequestBodyInterceptors)
  @Patch(':id')
  async update(@Param('id') id: string, @Body() data: UpdateEventDto) {
    const result = await this.eventService.update({ id }, data);
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: [result],
    });
  }

  //----------------------------------
  @ApiTags('Event')
  @ApiOperation({ summary: 'Remove Event by ID' })
  @Delete(':id')
  async remove(@Param('id') id: string) {
    return await this.eventService.remove(id);
  }
}
