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
  SetMetadata,
  ForbiddenException,
  UseInterceptors,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { CurrentMemberRoles } from 'src/common/decorators/current-member-roles.decorators';
import { Role } from 'src/role/entities/role.entity';
import { ActionEnum } from 'src/common/enums/action.enum';
import { AuthorizationMetaDataEnum } from 'src/common/enums/authorization-meta-data.enum';
import { ProcessEnum } from 'src/common/enums/process.enum';
import {
  requireTestcaseContentAccess,
  requireTestcaseItemEditable,
  visibleTestcaseContentsQuery,
} from '../helpers/testcase-access';
import { CurrentMember } from 'src/common/decorators/current-member.decorators';
import { AdminGuard } from 'src/common/guards/admin.guard';
import { AuthorizationGuard } from 'src/common/guards/authorization.guard';
import { UserGuard } from 'src/common/guards/user.guard';
import { responseGenerator } from 'src/common/helpers/response-generator';
import { ModifyPatchRequestBodyInterceptors } from 'src/common/interceptors/modify-patch-request-body.interceptor';
import { PaginationDto } from 'src/common/pagination-dto/pagination.dto';
import { Member } from 'src/member/entities/member.entity';
import { CreateTestcaseContentDto } from '../dto/input/create-test-case-content.dto';
import { UpdateTestcaseContentDto } from '../dto/input/update-test-case-content.dto';
import { GetTestcaseDto } from '../dto/response/get-test-case.dto';
import { TestcaseContentService } from '../services/test-case-content.service';

@Controller('')
export class TestcaseContentController {
  constructor(
    private readonly testcaseContentService: TestcaseContentService,
    private readonly dataSource: DataSource,
  ) {}

  //------------------------------
  @ApiTags('Admin / Test-Case-Content')
  @ApiOperation({ summary: 'Create Test-Case Content' })
  @ApiCreatedResponse({
    type: GetTestcaseDto,
  })
  @UseGuards(AdminGuard)
  @Post('admin/test-case/content')
  async createAdminScope(@Body() data: CreateTestcaseContentDto) {
    const result = await this.testcaseContentService.create(data);
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: result,
    });
  }

  //------------------------------
  @ApiTags('Test-Case-Content')
  @ApiOperation({ summary: 'Create Test-Case Content' })
  @ApiCreatedResponse({
    type: GetTestcaseDto,
  })
  @UseGuards(AuthorizationGuard)
  @UseGuards(UserGuard)
  @SetMetadata(AuthorizationMetaDataEnum.Action, [
    ActionEnum.PendingLayerTestcasesSubmit,
  ])
  @SetMetadata(AuthorizationMetaDataEnum.Process, ProcessEnum.AssessmentLayer)
  @Post('test-case/content')
  async createUserScope(
    @Body() data: CreateTestcaseContentDto,
    @CurrentMember() member: Member,
    @CurrentMemberRoles() roles: Role[],
  ) {
    await requireTestcaseItemEditable(
      this.dataSource,
      data.assessmentRequestId,
      data.testcaseItemId,
      member.id,
      roles,
    );
    const result = await this.testcaseContentService.create(data);
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: result,
    });
  }

  //------------------------------
  @ApiTags('Admin / Test-Case-Content')
  @ApiOperation({ summary: 'Get All Test-Case Contents' })
  @ApiCreatedResponse({
    type: [GetTestcaseDto],
  })
  @UseGuards(AdminGuard)
  @Get('admin/test-case/content')
  async findAllAdminScope(@Query() query: PaginationDto) {
    const result = await this.testcaseContentService.findAllPagination(query);
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: { data: result[0], count: result[1] },
    });
  }

  //------------------------------
  @ApiTags('Test-Case-Content')
  @ApiOperation({ summary: 'Get All Test-Case Contents' })
  @ApiCreatedResponse({
    type: [GetTestcaseDto],
  })
  @UseGuards(AuthorizationGuard)
  @UseGuards(UserGuard)
  @SetMetadata(AuthorizationMetaDataEnum.Action, [ActionEnum.ReadTestCase])
  @SetMetadata(AuthorizationMetaDataEnum.Process, ProcessEnum.AssessmentRequest)
  @Get('test-case/content')
  async findAllUserScope(
    @Query() query: PaginationDto,
    @CurrentMember() member: Member,
    @CurrentMemberRoles() roles: Role[],
  ) {
    const result = await visibleTestcaseContentsQuery(
      this.dataSource,
      member.id,
      roles,
    )
      .orderBy('content.createdAt', 'ASC')
      .addOrderBy('content.id', 'ASC')
      .skip(query.skip)
      .take(query.take)
      .getManyAndCount();
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: { data: result[0], count: result[1] },
    });
  }

  //------------------------------
  @ApiTags('Admin / Test-Case-Content')
  @ApiOperation({ summary: 'Get One Test-Case Content By ID' })
  @ApiCreatedResponse({
    type: GetTestcaseDto,
  })
  @UseGuards(AdminGuard)
  @Get('admin/test-case/content/:id')
  async findOneAdminScope(@Param('id') id: string) {
    const result = await this.testcaseContentService.findOne({
      where: { id },
      relations: { testcaseItem: true },
    });
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: result,
    });
  }

  //------------------------------
  @ApiTags('Test-Case-Content')
  @ApiOperation({ summary: 'Get One Test-Case Content By Id' })
  @ApiCreatedResponse({
    type: GetTestcaseDto,
  })
  @UseGuards(AuthorizationGuard)
  @UseGuards(UserGuard)
  @SetMetadata(AuthorizationMetaDataEnum.Action, [ActionEnum.ReadTestCase])
  @SetMetadata(AuthorizationMetaDataEnum.Process, ProcessEnum.AssessmentRequest)
  @Get('test-case/content/:id')
  async findOneUserScope(
    @Param('id') id: string,
    @CurrentMember() member: Member,
    @CurrentMemberRoles() roles: Role[],
  ) {
    const result = await requireTestcaseContentAccess(
      this.dataSource,
      id,
      member.id,
      roles,
    );
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: result,
    });
  }

  //------------------------------
  @ApiTags('Admin / Test-Case-Content')
  @ApiOperation({ summary: 'Update Test-Case Content By Id' })
  @ApiCreatedResponse({
    type: GetTestcaseDto,
  })
  @UseGuards(AdminGuard)
  @UseInterceptors(ModifyPatchRequestBodyInterceptors)
  @Patch('admin/test-case/content/:id')
  async updateAdminScope(
    @Param('id') id: string,
    @Body() data: UpdateTestcaseContentDto,
    @CurrentMember() member: Member,
  ) {
    const result = await this.testcaseContentService.update(
      { id },
      data,
      member.id,
    );
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: [result],
    });
  }

  //------------------------------
  @ApiTags('Test-Case-Content')
  @ApiOperation({ summary: 'Update Test-Case Content By Id' })
  @ApiCreatedResponse({
    type: GetTestcaseDto,
  })
  @UseGuards(AuthorizationGuard)
  @UseGuards(UserGuard)
  @UseInterceptors(ModifyPatchRequestBodyInterceptors)
  @SetMetadata(AuthorizationMetaDataEnum.Action, [
    ActionEnum.PendingLayerTestcasesSubmit,
  ])
  @SetMetadata(AuthorizationMetaDataEnum.Process, ProcessEnum.AssessmentLayer)
  @Patch('test-case/content/:id')
  async updateUserScope(
    @Param('id') id: string,
    @Body() data: UpdateTestcaseContentDto,
    @CurrentMember() member: Member,
    @CurrentMemberRoles() roles: Role[],
  ) {
    const existing = await requireTestcaseContentAccess(
      this.dataSource,
      id,
      member.id,
      roles,
      true,
    );
    if (
      (data.assessmentRequestId !== undefined &&
        data.assessmentRequestId !== existing.assessmentRequestId) ||
      (data.testcaseItemId !== undefined &&
        data.testcaseItemId !== existing.testcaseItemId)
    ) {
      throw new ForbiddenException();
    }
    const result = await this.testcaseContentService.update(
      { id },
      data,
      member.id,
    );
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: [result],
    });
  }

  //------------------------------
  @ApiTags('Admin / Test-Case-Content')
  @ApiOperation({ summary: 'Remove Test-Case Content By Id' })
  @ApiCreatedResponse({
    type: GetTestcaseDto,
  })
  @UseGuards(AdminGuard)
  @Delete('admin/test-case/content/:id')
  async removeAdminScope(@Param('id') id: string) {
    return await this.testcaseContentService.remove(id);
  }

  //------------------------------
  @ApiTags('Test-Case-Content')
  @ApiOperation({ summary: 'Remove Test-Case Content By Id' })
  @ApiCreatedResponse({
    type: GetTestcaseDto,
  })
  @UseGuards(AuthorizationGuard)
  @UseGuards(UserGuard)
  @SetMetadata(AuthorizationMetaDataEnum.Action, [
    ActionEnum.PendingLayerTestcasesSubmit,
  ])
  @SetMetadata(AuthorizationMetaDataEnum.Process, ProcessEnum.AssessmentLayer)
  @Delete('test-case/content/:id')
  async removeUserScope(
    @Param('id') id: string,
    @CurrentMember() member: Member,
    @CurrentMemberRoles() roles: Role[],
  ) {
    await requireTestcaseContentAccess(
      this.dataSource,
      id,
      member.id,
      roles,
      true,
    );
    return await this.testcaseContentService.remove(id);
  }
}
