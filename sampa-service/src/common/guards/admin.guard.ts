import {
  CanActivate,
  ExecutionContext,
  HttpException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Vault } from 'src/vault/vault';
import httpClient from '../helpers/http-client';

@Injectable()
export class AdminGuard implements CanActivate {
  constructor() {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();

    try {
      const IDP_SERVICE_URL = await Vault.instance.get('IDP_SERVICE_URL');

      const { data } = await httpClient.get(
        `${IDP_SERVICE_URL}/idp/api/v1/admins/current-admin`,
        {
          headers: {
            Cookie: request.headers.cookie,
            'Content-Type':
              request.headers['content-type'] || 'application/json',
          },
          withCredentials: true,
        },
      );

      request.admin = data;
      return true;
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new UnauthorizedException();
    }
  }
}
