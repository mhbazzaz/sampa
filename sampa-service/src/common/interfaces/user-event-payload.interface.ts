import { IIdpUser } from './idp-user.interface';

export interface IUserEventPayload extends IIdpUser {
  roleIds?: string[];
}
