import {
  Controller,
  ForbiddenException,
  Get,
  Query,
  SetMetadata,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentMemberRoles } from 'src/common/decorators/current-member-roles.decorators';
import { CurrentMember } from 'src/common/decorators/current-member.decorators';
import { ActionEnum } from 'src/common/enums/action.enum';
import { AuthorizationMetaDataEnum } from 'src/common/enums/authorization-meta-data.enum';
import { ProcessEnum } from 'src/common/enums/process.enum';
import { AuthorizationGuard } from 'src/common/guards/authorization.guard';
import { UserGuard } from 'src/common/guards/user.guard';
import { responseGenerator } from 'src/common/helpers/response-generator';
import { Member } from 'src/member/entities/member.entity';
import { Role } from 'src/role/entities/role.entity';
import { AssessmentWorkloadFilterDto } from '../dto/input/assessment-workload-filter.dto';
import { AssessmentWorkloadService } from '../services/assessment-workload.service';

@ApiTags('Assessment')
@Controller('assessment/reports/workload')
@UseGuards(UserGuard, AuthorizationGuard)
export class AssessmentWorkloadController {
  constructor(private readonly service: AssessmentWorkloadService) {}

  @Get()
  @ApiOperation({
    summary: 'Get workload and activity analytics grouped by assessor',
    description:
      'Successful actions are counted by timestamp. Only the assigned auditor who hands off a layer receives credit. elapsedMinutes counts the portion of each completed period within the requested window, preserving the original timestamps. Open periods contribute zero. Member totals sum the credited layer minutes.',
  })
  @SetMetadata(AuthorizationMetaDataEnum.Action, [ActionEnum.ReadForTeam])
  @SetMetadata(AuthorizationMetaDataEnum.Process, ProcessEnum.AssessmentLayer)
  async getReport(
    @CurrentMember() member: Member | undefined,
    @CurrentMemberRoles() roles: Role[] | undefined,
    @Query() filters: AssessmentWorkloadFilterDto,
  ) {
    if (!member?.id) {
      throw new UnauthorizedException();
    }
    if (!roles?.length) {
      throw new ForbiddenException();
    }

    const data = await this.service.getReport(member.id, roles, filters);
    return responseGenerator({ statusCode: 200, message: 'successful', data });
  }
}
