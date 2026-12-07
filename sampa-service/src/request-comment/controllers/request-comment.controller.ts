import {
  Body,
  Controller,
  Get,
  ForbiddenException,
  Param,
  Post,
  Query,
  SetMetadata,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ActionRepository } from 'src/action/repositories/action.repository';
import { AssessmentRequestRepository } from 'src/assessment/repositories/assessment-request.repository';
import { CurrentMemberRoles } from 'src/common/decorators/current-member-roles.decorators';
import { Role } from 'src/role/entities/role.entity';
import { In } from 'typeorm';
import { IsUUIDPipe } from 'src/common/pipes/parse-uuid.pipe';
import { CurrentMember } from 'src/common/decorators/current-member.decorators';
import { ActionEnum } from 'src/common/enums/action.enum';
import { AuthorizationMetaDataEnum } from 'src/common/enums/authorization-meta-data.enum';
import { ProcessEnum } from 'src/common/enums/process.enum';
import { AuthorizationGuard } from 'src/common/guards/authorization.guard';
import { UserGuard } from 'src/common/guards/user.guard';
import { responseGenerator } from 'src/common/helpers/response-generator';
import { PaginationDto } from 'src/common/pagination-dto/pagination.dto';
import { Member } from 'src/member/entities/member.entity';
import { CreateRequestCommentForDataMigrationDto } from '../dto/input/create-request-comment-for-data-migration.dto';
import { CreateRequestCommentDto } from '../dto/input/create-request-comment.dto';
import { RequestCommentService } from '../services/request-comment.service';

@ApiTags('Request-Comment')
@Controller('request-comment')
export class RequestCommentController {
  constructor(
    private readonly testCaseRequestCommentService: RequestCommentService,
    private readonly assessmentRequestRepository: AssessmentRequestRepository,
    private readonly actionRepository: ActionRepository,
  ) {}

  //------------------------------
  @ApiOperation({
    summary: `Create Request Comment, ${ActionEnum.CreateRequestComment} | ${ProcessEnum.AssessmentRequest}`,
  })
  @UseGuards(AuthorizationGuard)
  @UseGuards(UserGuard)
  @SetMetadata(
    AuthorizationMetaDataEnum.Action,
    ActionEnum.CreateRequestComment,
  )
  @SetMetadata(AuthorizationMetaDataEnum.Process, ProcessEnum.AssessmentRequest)
  @Post('')
  async create(
    @Body() data: CreateRequestCommentDto,
    @CurrentMember() member: Member,
  ) {
    const result = await this.testCaseRequestCommentService.create(
      data,
      member,
    );
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: result,
    });
  }

  //------------------------------
  @ApiOperation({
    summary: 'Create Request for Data Migration',
  })
  @UseGuards(AuthorizationGuard)
  @UseGuards(UserGuard)
  @Post('data-migration')
  async createForMigration(
    @Body() data: CreateRequestCommentForDataMigrationDto,
  ) {
    const result =
      await this.testCaseRequestCommentService.createForMigration(data);
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: result,
    });
  }

  //------------------------------
  @ApiOperation({
    summary: `Get Request Comment, ${ActionEnum.GetRequestComment} | ${ProcessEnum.AssessmentRequest}`,
  })
  @UseGuards(AuthorizationGuard)
  @UseGuards(UserGuard)
  @SetMetadata(AuthorizationMetaDataEnum.Action, ActionEnum.GetRequestComment)
  @SetMetadata(AuthorizationMetaDataEnum.Process, ProcessEnum.AssessmentRequest)
  @Get(':id')
  async findAll(
    @Query() query: PaginationDto,
    @Param('id', IsUUIDPipe) requestId: string,
    @CurrentMember() member: Member,
    @CurrentMemberRoles() roles: Role[],
  ) {
    const actions = await this.actionRepository.findAll({
      relations: { process: true },
      where: { roles: { id: In(roles.map((role) => role.id)) } },
    });
    const request = await this.assessmentRequestRepository
      .getRequestWhetherUserCanReadItOrItIsUsers(
        requestId,
        member,
        roles,
        actions,
        ['assessmentLayers.assessmentTeams'],
      );
    if (!request) throw new ForbiddenException();

    const data = await this.testCaseRequestCommentService.findAllPagination(
      query.skip,
      query.take,
      requestId,
    );
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: { data: data[0], count: data[1] },
    });
  }
}
