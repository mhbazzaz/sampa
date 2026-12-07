import {
  BadRequestException,
  forwardRef,
  Inject,
  Injectable,
} from '@nestjs/common';
import { I18nService } from 'nestjs-i18n';
import { AssetToAudit } from 'src/asset/entities/asset-to-audit.entity';
import { AssetService } from 'src/asset/services/asset-to-audit.service';
import { UserDto } from 'src/group-membership/dto/input/create-group-membership.dto';
import { GroupMembership } from 'src/group-membership/entities/group-membership.entity';
import { GroupMembershipService } from 'src/group-membership/services/group-membership.service';
import { Member } from 'src/member/entities/member.entity';
import {
  DataSource,
  FindOneOptions,
  FindOptionsWhere,
  IsNull,
  Not,
} from 'typeorm';
import { CreateGroupDto } from '../dto/input';
import { Group } from '../entities/group.entity';
import { GroupRepository } from '../repositories/group.repository';

@Injectable()
export class GroupService {
  constructor(
    private readonly groupRepository: GroupRepository,
    private readonly assetService: AssetService,
    private readonly i18nService: I18nService,
    @Inject(forwardRef(() => GroupMembershipService))
    private readonly groupMembershipService: GroupMembershipService,
    private readonly dataSource: DataSource,
  ) {}

  //------------------------------
  async findOne(data: FindOneOptions<Group>): Promise<Group | null> {
    return this.groupRepository.findOne(data);
  }

  //------------------------------
  async findAll() {
    return this.groupRepository.findAll();
  }

  //------------------------------
  async update(data: FindOptionsWhere<Group>, updateGroup: Partial<Group>) {
    return this.groupRepository.update(data, updateGroup);
  }

  //------------------------------
  async remove(data: FindOptionsWhere<Group>) {
    return this.groupRepository.findAndDelete(data);
  }

  //------------------------------
  async findAllPagination(skip: number, take: number, memberId: string) {
    return this.groupRepository.findAllPagination(skip, take, {
      order: { createdAt: 'DESC' },
      relations: { asset: true, groupMembership: true },
      where: {
        archived: false,
        groupMembership: { isLead: true, userId: memberId },
        asset: { id: Not(IsNull()) },
      },
    });
  }

  //------------------------------
  async createForDataMigration(data: CreateGroupDto) {
    const {
      assetReferenceId: referenceId,
      assetTypeId,
      bindingType,
      applicants,
      assetTitle,
      superiorId,
      baseline,
    } = data;

    const groupName = this.generateGroupname(
      `${referenceId}-${baseline}`,
      superiorId!,
    );

    return this.dataSource.transaction(async (manager) => {
      try {
        let group = await manager.getRepository(Group).findOne({
          where: { name: groupName },
          relations: { asset: true },
        });

        let assetToAudit: AssetToAudit | null = group?.asset ?? null;

        if (!assetToAudit) {
          assetToAudit = await manager.getRepository(AssetToAudit).findOne({
            where: { referenceId, baseline },
          });
        }

        if (!assetToAudit) {
          assetToAudit = await this.assetService.create(
            {
              referenceId,
              title: assetTitle,
              assetTypeId,
              baseline,
            },
            manager,
          );
        }

        if (!group) {
          group = await this.groupRepository.createGroup(
            {
              name: groupName || `Group-${Date.now()}`,
              asset: assetToAudit,
              bindingType,
              superiorId,
            },
            manager,
          );
        }

        const membershipRepository = manager.getRepository(GroupMembership);

        const existingMemberships = await membershipRepository.find({
          where: { groupId: group.id },
        });

        const existingUserIds = new Set(
          existingMemberships.map((membership) => membership.userId),
        );

        const createdMemberships: GroupMembership[] = [];

        if (superiorId && !existingUserIds.has(superiorId)) {
          const leadMembership = await this.groupMembershipService.save(
            {
              userId: superiorId,
              isLead: true,
              isMember: false,
              group,
            },
            manager,
          );

          createdMemberships.push(leadMembership);
          existingUserIds.add(superiorId);
        }

        const usersData = (applicants ?? []).map((username) => ({
          isLead: false,
          isMember: true,
          username,
        })) as UserDto[];

        const applicantMemberships =
          await this.groupMembershipService.createDataMigration(
            {
              groupId: group.id,
              usersData,
            },
            manager,
          );

        createdMemberships.push(...applicantMemberships);

        return {
          group,
          memberships: createdMemberships,
        };
      } catch (error) {
        throw error;
      }
    });
  }

  //------------------------------
  async createGroup(data: CreateGroupDto, member: Member) {
    const {
      assetReferenceId: referenceId,
      assetTypeId,
      bindingType,
      applicants,
      assetTitle,
      superiorId,
      baseline,
    } = data;

    const groupName = this.generateGroupname(
      referenceId + '-' + baseline,
      member.id,
    );
    const foundGroup = await this.findOne({
      where: { name: groupName, asset: { id: Not(IsNull()) } },
      relations: { asset: true },
    });
    if (foundGroup) {
      throw new BadRequestException(
        this.i18nService.t('messages.ERROR_DUPLICATE_GROUP'),
      );
    }

    let assetToAudit = await this.assetService.findOne({
      where: { referenceId, baseline },
    });

    return await this.dataSource.transaction(async (manager) => {
      if (!assetToAudit)
        assetToAudit = await this.assetService.create(
          {
            referenceId,
            title: assetTitle,
            assetTypeId,
            baseline,
          },
          manager,
        );

      const createdGroup = await this.groupRepository.createGroup(
        {
          name: groupName || `Group-${Date.now()}`,
          asset: assetToAudit,
          bindingType,
          superiorId,
        },
        manager,
      );

      const leadGroupMembership = await this.groupMembershipService.save(
        {
          userId: member.id,
          isLead: true,
          group: createdGroup,
        },
        manager,
      );

      const usersData = applicants.map((username) => ({
        isLead: false,
        isMember: true,
        username,
      })) as UserDto[];

      const memberships = await this.groupMembershipService.create(
        {
          groupId: createdGroup.id,
          usersData,
        },
        manager,
      );

      memberships.push(leadGroupMembership);

      return { group: createdGroup, memberships };
    });
  }

  private generateGroupname(assetReferenceId: string, memberId: string) {
    return `${assetReferenceId} ${memberId}`;
  }

  //------------------------------
  // private async groupNameGenerator(
  //   assetReferenceId: string,
  //   applicantManagerId: string,
  // ): Promise<string> {
  //   const [applicant, asset] = await Promise.all([
  //     this.memberService.findOne({ where: { id: applicantManagerId } }),
  //     this.assetService.findOne({ where: { id: assetReferenceId } }),
  //   ]);

  //   if (!applicant || !asset) {
  //     throw new BadRequestException(
  //       this.i18nService.t(
  //         'messages.ERROR_NOT_FOUND_ASSETS_OR_APPLICANT_MANAGER',
  //       ),
  //     );
  //   }

  //   const IDP_SERVICE_INTERNAL_TOKEN = await Vault.instance.get(
  //     'IDP_SERVICE_INTERNAL_TOKEN',
  //     'share',
  //   );
  //   const IDP_SERVICE_URL = await Vault.instance.get('IDP_SERVICE_URL');

  //   const applicantInfo = await axios.get(
  //     `${IDP_SERVICE_URL}/${applicantManagerId}`,
  //     {
  //       headers: {
  //         'x-internal-communication-token': IDP_SERVICE_INTERNAL_TOKEN,
  //       },
  //     },
  //   );

  //   if (!applicantInfo) {
  //     throw new BadRequestException(
  //       this.i18nService.t('messages.ERROR_APPLICANT_INFO'),
  //     );
  //   }

  //   const groupName = `${asset.title} - ${applicantInfo.data.firstName} ${applicantInfo.data.lastName}`;
  //   return groupName;
  // }
}
