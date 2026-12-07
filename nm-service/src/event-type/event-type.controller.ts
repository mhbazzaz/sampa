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
import { UserGuard } from 'src/common/guards/user.guard';
import { responseGenerator } from 'src/common/helpers/response-generator';
import { ModifyPatchRequestBodyInterceptors } from 'src/common/interceptors/modify-patch-request-body.interceptor';
import { CreateEventTypeDto } from './dto/request/create-event-type.dto';
import { FindFilteredEventTypeUserScopeDto } from './dto/request/find-filtered-type-user-scope.dto';
import { FindFilteredEventTypeDto } from './dto/request/find-filtered-type.dto';
import { UpdateEventTypeDto } from './dto/request/update-event-type.dto';
import { EventTypeService } from './event-type.service';
import { InternalCommunicationGuard } from 'src/common/guards/internal-communication.guard';

@Controller('')
export class EventTypeController {
  constructor(private readonly eventTypeService: EventTypeService) {}

  //------------------------------
  @ApiTags('Admin | Event-Type')
  @ApiOperation({ summary: 'Create Event Type' })
  // @ApiBearerAuth('adminAccessToken')
  // @UseGuards(AdminGuard)
  @Post('admin/event-type')
  async create(@Body() data: CreateEventTypeDto) {
    const result = await this.eventTypeService.create(data);
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: result,
    });
  }

  //------------------------------
  @ApiTags('Event-Type')
  @ApiOperation({ summary: 'Get Event Type With Specific Code' })
  // @ApiHeader({ name: 'x-internal-communication-token' })
  // @UseGuards(InternalCommunicationGuard)
  @Get('event-type')
  async findUserScope(@Query() query: FindFilteredEventTypeUserScopeDto) {
    const data = await this.eventTypeService.findUserScope(query);
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data,
    });
  }

  //------------------------------
  @ApiTags('Admin | Event-Type')
  @ApiOperation({ summary: 'Get All Event Type' })
  // @ApiBearerAuth('adminAccessToken')
  // @UseGuards(AdminGuard)
  @Get('admin/event-type')
  async findAllAdminScope(@Query() query: FindFilteredEventTypeDto) {
    const data = await this.eventTypeService.findAllPagination(query);
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: { data: data[0], count: data[1] },
    });
  }

  //------------------------------
  @ApiTags('Admin | Event-Type')
  @ApiOperation({ summary: 'Get One Event Type' })
  // @ApiBearerAuth('adminAccessToken')
  // @UseGuards(AdminGuard)
  @Get('admin/event-type/:id')
  async findOne(@Param('id') id: string) {
    const result = await this.eventTypeService.findOne({ where: { id } });
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: result,
    });
  }

  //------------------------------
  @ApiTags('Admin | Event-Type')
  @ApiOperation({ summary: 'Update Event Type' })
  // @ApiBearerAuth('adminAccessToken')
  // @UseGuards(AdminGuard)
  @UseInterceptors(ModifyPatchRequestBodyInterceptors)
  @Patch('admin/event-type/:id')
  async update(@Param('id') id: string, @Body() data: UpdateEventTypeDto) {
    const result = await this.eventTypeService.update({ id }, data);
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: [result],
    });
  }

  //----------------------------------
  @ApiTags('Admin | Event-Type')
  @ApiOperation({ summary: 'Remove Event Type by ID' })
  // @ApiBearerAuth('adminAccessToken')
  // @UseGuards(AdminGuard)
  @Delete('admin/event-type/:id')
  async remove(@Param('id') id: string) {
    return await this.eventTypeService.remove(id);
  }
}
