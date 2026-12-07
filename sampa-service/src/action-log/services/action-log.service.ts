import { Injectable } from '@nestjs/common';
import { I18nService } from 'nestjs-i18n';
import httpClient from 'src/common/helpers/http-client';
import { Role } from 'src/role/entities/role.entity';
import { RoleRepository } from 'src/role/repositories/role.repository';
import { Vault } from 'src/vault/vault';
import { In } from 'typeorm';
import { GetActionLogQueryDto } from '../dto/input/get-action-log-query.dto';
import { ActionLog } from '../entities/action-log.entity';
import { ActionLogRepository } from '../repositories/action-log.repository';

@Injectable()
export class ActionLogService {
  constructor(
    private readonly actionLogRepository: ActionLogRepository,
    private readonly roleRepository: RoleRepository,
    private readonly i18nService: I18nService,
  ) {}

  //------------------------------
  async getDetailedLogs(
    assessmentRequestId: string,
    query: GetActionLogQueryDto,
  ) {
    const logs = await this.actionLogRepository.getDetailedLogs(
      assessmentRequestId,
      query,
    );

    const roleIds = [...new Set(logs.flatMap((log) => log.roleIds ?? []))];
    const roles = roleIds.length
      ? await this.roleRepository.findAll({
          where: { id: In(roleIds) },
          relations: {
            actions: true,
          },
        })
      : [];

    const rolesMap = new Map<string, Role>(
      roles.map((role) => [role.id, role]),
    );

    const IDP_SERVICE_INTERNAL_TOKEN = await Vault.instance.get(
      'IDP_SERVICE_INTERNAL_TOKEN',
      'share',
    );

    const IDP_SERVICE_URL = await Vault.instance.get('IDP_SERVICE_URL');

    const users: Record<string, any> = {};

    for (const log of logs) {
      const matchingRoles = (log.roleIds ?? [])
        .map((id) => rolesMap.get(id))
        .filter(
          (role): role is Role =>
            !!role &&
            !!role.actions?.some((action) => action.name === log.action),
        );

      log.roleIds = matchingRoles.map((role) => role.id);

      if (!(log.userId in users)) {
        try {
          const { data } = await httpClient.get(
            `${IDP_SERVICE_URL}/idp/api/v1/users/${log.userId}`,
            {
              headers: {
                'x-internal-communication-token': IDP_SERVICE_INTERNAL_TOKEN,
              },
            },
          );

          users[log.userId] = data.data;
        } catch (error) {
          console.log(`Failed to fetch user for ID ${log.userId}:`, error);
          users[log.userId] = null;
        }
      }

      const baseUser = users[log.userId];

      if (!baseUser) {
        (log as any).user = null;
        continue;
      }

      const roleNames = matchingRoles.map((role) => ({
        name: role.name,
        nameFa: role.nameFa,
      }));

      log.user = {
        ...baseUser,
        roles: roleNames,
      } as any;
    }

    const dataToReturn: {
      assessmentRequest: ActionLog[];
      assessmentLayers: Record<string, ActionLog[]>;
    } = {
      assessmentRequest: [],
      assessmentLayers: {},
    };

    for (const log of logs) {
      if (!log.assessmentLayerId) {
        dataToReturn.assessmentRequest.push(log);
      } else {
        (dataToReturn.assessmentLayers[log.assessmentLayerId] ??= []).push(log);
      }
    }

    return dataToReturn;
  }
}
