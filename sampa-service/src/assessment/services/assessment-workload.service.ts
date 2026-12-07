import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { CategoryEnum } from 'src/common/enums/category.enum';
import { Role } from 'src/role/entities/role.entity';
import { AssessmentWorkloadFilterDto } from '../dto/input/assessment-workload-filter.dto';
import { AssessmentWorkloadRepository } from '../repositories/assessment-workload.repository';

@Injectable()
export class AssessmentWorkloadService {
  constructor(private readonly repository: AssessmentWorkloadRepository) {}

  getReport(
    memberId: string,
    roles: Role[],
    filters: AssessmentWorkloadFilterDto,
  ) {
    const internalRoles = roles.filter(
      (role) => role.category === CategoryEnum.INTERNAL,
    );
    const isSAM = internalRoles.some((role) => role.name.endsWith(' SAM'));
    const isSupervisor = internalRoles.some((role) =>
      role.name.endsWith(' supervisor'),
    );
    if (!isSAM && !isSupervisor) {
      throw new ForbiddenException(
        'این گزارش فقط برای سرپرست‌ها و ناظرهای ارزیابی قابل دسترسی است.',
      );
    }

    if (filters.from && filters.to && filters.from > filters.to) {
      throw new BadRequestException(
        'تاریخ شروع باید قبل از تاریخ پایان یا برابر با آن باشد.',
      );
    }

    return this.repository.findReport(
      { memberId, isSAM, isSupervisor },
      filters,
    );
  }
}
