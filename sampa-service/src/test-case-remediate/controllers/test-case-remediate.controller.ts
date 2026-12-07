import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  SetMetadata,
  ForbiddenException,
  UseGuards,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { CurrentMemberRoles } from 'src/common/decorators/current-member-roles.decorators';
import { ActionEnum } from 'src/common/enums/action.enum';
import { AuthorizationMetaDataEnum } from 'src/common/enums/authorization-meta-data.enum';
import { ProcessEnum } from 'src/common/enums/process.enum';
import { Role } from 'src/role/entities/role.entity';
import {
  requireTestcaseContentAccess,
  visibleTestcaseContentsQuery,
} from 'src/test-case/helpers/testcase-access';
import { TestcaseRemediate } from '../entities/test-case-remediate.entity';
import { CurrentMember } from 'src/common/decorators/current-member.decorators';
import { AuthorizationGuard } from 'src/common/guards/authorization.guard';
import { UserGuard } from 'src/common/guards/user.guard';
import { responseGenerator } from 'src/common/helpers/response-generator';
import { Member } from 'src/member/entities/member.entity';
import { CreateTestcaseRemediateForDataMigrationDto } from '../dto/input/create-remediate-data-migration.dto';
import { CreateTestcaseRemediateDto } from '../dto/input/create-remediate.dto';
import { FindAllRemediateQueryDto } from '../dto/input/find-all-remediate-query.dto';
import { GetTestcaseRemediateDto } from '../dto/response/get-remediate.dto';
import { TestcaseRemediateService } from '../services/test-case-remediate.service';

@ApiTags('Test-Case-Remediate')
@Controller('test-case/remediate')
export class TestcaseRemediateController {
  constructor(
    private readonly testcaseRemediateService: TestcaseRemediateService,
    private readonly dataSource: DataSource,
  ) {}

  //------------------------------
  @ApiOperation({ summary: 'Create Test-Case Remediate for Data Migration' })
  @ApiCreatedResponse({
    type: GetTestcaseRemediateDto,
  })
  @Post('data-migration')
  async createForDataMigration(
    @Body() data: CreateTestcaseRemediateForDataMigrationDto,
  ) {
    const result =
      await this.testcaseRemediateService.createForDataMigration(data);
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: result,
    });
  }

  //------------------------------
  @ApiOperation({ summary: 'Create Test-Case Remediate' })
  @ApiCreatedResponse({
    type: GetTestcaseRemediateDto,
  })
  @UseGuards(AuthorizationGuard)
  @UseGuards(UserGuard)
  @SetMetadata(AuthorizationMetaDataEnum.Action, [ActionEnum.ReadTestCase])
  @SetMetadata(AuthorizationMetaDataEnum.Process, ProcessEnum.AssessmentRequest)
  @Post('')
  async create(
    @CurrentMember() member: Member,
    @Body() data: CreateTestcaseRemediateDto,
    @CurrentMemberRoles() roles: Role[],
  ) {
    await requireTestcaseContentAccess(
      this.dataSource,
      data.testcaseContentId,
      member.id,
      roles,
    );
    const result = await this.testcaseRemediateService.create(member, data);
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: result,
    });
  }

  //------------------------------
  @ApiOperation({ summary: 'Get All Test-Case Remediate' })
  @ApiCreatedResponse({
    type: [GetTestcaseRemediateDto],
  })
  @UseGuards(AuthorizationGuard)
  @UseGuards(UserGuard)
  @SetMetadata(AuthorizationMetaDataEnum.Action, [ActionEnum.ReadTestCase])
  @SetMetadata(AuthorizationMetaDataEnum.Process, ProcessEnum.AssessmentRequest)
  @Get('')
  async findAll(
    @Query() query: FindAllRemediateQueryDto,
    @CurrentMember() member: Member,
    @CurrentMemberRoles() roles: Role[],
  ) {
    const visible = visibleTestcaseContentsQuery(
      this.dataSource,
      member.id,
      roles,
    ).select('content.id');
    const qb = this.dataSource
      .getRepository(TestcaseRemediate)
      .createQueryBuilder('remediate')
      .leftJoinAndSelect('remediate.testcaseContent', 'testcaseContent')
      .leftJoinAndSelect('remediate.member', 'member')
      .where(`remediate.testcaseContentId IN (${visible.getQuery()})`)
      .setParameters(visible.getParameters())
      .orderBy('remediate.createdAt', 'DESC');
    if (query.testcaseContentId) {
      qb.andWhere('remediate.testcaseContentId = :contentId', {
        contentId: query.testcaseContentId,
      });
    }
    const result = await qb.getMany();
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: result,
    });
  }

  //------------------------------
  @ApiOperation({ summary: 'Get One Test-Case Remediate By Id' })
  @ApiCreatedResponse({
    type: GetTestcaseRemediateDto,
  })
  @UseGuards(AuthorizationGuard)
  @UseGuards(UserGuard)
  @SetMetadata(AuthorizationMetaDataEnum.Action, [ActionEnum.ReadTestCase])
  @SetMetadata(AuthorizationMetaDataEnum.Process, ProcessEnum.AssessmentRequest)
  @Get(':id')
  async findOne(
    @Param('id') id: string,
    @CurrentMember() member: Member,
    @CurrentMemberRoles() roles: Role[],
  ) {
    const result = await this.testcaseRemediateService.findOne({
      where: { id },
      relations: { testcaseContent: true },
    });
    if (!result) throw new ForbiddenException();
    await requireTestcaseContentAccess(
      this.dataSource,
      result.testcaseContentId,
      member.id,
      roles,
    );
    return responseGenerator({
      statusCode: 200,
      message: 'successful',
      data: result,
    });
  }
}
