import { BadRequestException, Injectable } from '@nestjs/common';
import { I18nService } from 'nestjs-i18n';
import { Member } from 'src/member/entities/member.entity';
import { MemberRepository } from 'src/member/repositories/member.repository';
import { DeepPartial, FindOneOptions, FindOptionsWhere } from 'typeorm';
import { CreateRequestCommentForDataMigrationDto } from '../dto/input/create-request-comment-for-data-migration.dto';
import { RequestComment } from '../entities/request-comment.entity';
import { RequestCommentRepository } from '../repositories/request-comment.repository';

@Injectable()
export class RequestCommentService {
  constructor(
    private readonly requestCommentRepository: RequestCommentRepository,
    private readonly memberRepository: MemberRepository,
    private readonly i18nService: I18nService,
  ) {}

  //------------------------------
  async create(
    data: DeepPartial<RequestComment>,
    member: Member,
  ): Promise<RequestComment> {
    const user = await this.memberRepository.findOne({
      where: { id: member.id },
      relations: { roles: true },
    });

    let roleId = user!.roles!.find(
      (role) => role.name.split(' ')[1] === 'auditor',
    )?.id;

    if (!roleId) {
      roleId = user!.roles!.find(
        (role) => role.name.split(' ')[1] === 'supervisor',
      )?.id;
    }

    if (!roleId) {
      roleId = user!.roles!.find(
        (role) => role.name.split(' ')[1] === 'SAM',
      )?.id;
    }

    if (!roleId) {
      roleId = user!.roles!.find((role) => role.name === 'applicant')?.id;
    }

    if (!roleId) {
      roleId = user!.roles!.find(
        (role) => role.name === 'applicant manager',
      )?.id;
    }

    if (!roleId) {
      roleId = user!.roles!.find((role) => role.name === 'ciso')?.id;
    }

    return this.requestCommentRepository.save({
      requestId: data.requestId,
      memberId: member.id,
      comment: data.comment,
      roleId,
    });
  }

  //------------------------------
  async createForMigration(
    data: CreateRequestCommentForDataMigrationDto,
  ): Promise<RequestComment> {
    const user = await this.memberRepository.findOne({
      where: { id: data.supervisorId },
      relations: { roles: true },
    });

    if (!user) {
      throw new BadRequestException(
        `Member not found for supervisorId: ${data.supervisorId}`,
      );
    }

    const roleId = user.roles?.[0]?.id ?? undefined;

    return this.requestCommentRepository.save({
      requestId: data.requestId,
      memberId: data.supervisorId,
      comment: data.comment,
      roleId,
    });
  }

  //------------------------------
  async findOne(
    data: FindOneOptions<RequestComment>,
  ): Promise<RequestComment | null> {
    return this.requestCommentRepository.findOne(data);
  }

  //------------------------------
  async findAll() {
    return this.requestCommentRepository.findAll();
  }

  //------------------------------
  async update(
    data: FindOptionsWhere<RequestComment>,
    updateRequestComment: Partial<RequestComment>,
  ) {
    return this.requestCommentRepository.update(data, updateRequestComment);
  }

  //------------------------------
  async remove(data: FindOptionsWhere<RequestComment>) {
    return this.requestCommentRepository.findAndDelete(data);
  }

  //------------------------------
  async findAllPagination(skip: number, take: number, requestId: string) {
    return this.requestCommentRepository.findAllPagination(skip, take, {
      order: { createdAt: 'DESC' },
      where: { requestId },
      relations: { member: true, role: true },
    });
  }
}
