import { BadRequestException } from '@nestjs/common';
import axios from 'axios';
import { stringify } from 'qs';
import { UserDto } from 'src/group-membership/dto/input/create-group-membership.dto';
import { Vault } from 'src/vault/vault';
import httpClient from './http-client';

type IdpUser = {
  id: string;
  username: string | null;
  domain: string;
  firstName: string | null;
  lastName: string | null;
};

type MappedUserDto = UserDto & {
  mappedUser: IdpUser;
};

export const userMapperWithUsername = async (
  array: UserDto[],
): Promise<MappedUserDto[]> => {
  const IDP_SERVICE_URL = await Vault.instance.get('IDP_SERVICE_URL');

  const IDP_SERVICE_INTERNAL_TOKEN = await Vault.instance.get(
    'IDP_SERVICE_INTERNAL_TOKEN',
    'share',
  );

  const usernames = [
    ...new Set(
      array
        .map((data) => {
          if (!data.username) {
            return null;
          }

          return data.username.replace(/^iranet\\/, '');
        })
        .filter((username): username is string => Boolean(username)),
    ),
  ];

  if (usernames.length === 0) {
    return [];
  }

  const query = stringify({
    usernames,
  });

  try {
    const response = await httpClient.get<{
      data: IdpUser[];
    }>(
      `${IDP_SERVICE_URL}/idp/api/v1/users/get-multiple-by-username?${query}`,
      {
        headers: {
          'x-internal-communication-token': IDP_SERVICE_INTERNAL_TOKEN,
        },
      },
    );

    const users = response.data.data;
    const record: Record<string, IdpUser> = {};

    for (const user of users) {
      if (user.username) {
        record[user.username] = user;
      }
    }

    return array.map((element) => {
      if (!element.username) {
        throw new BadRequestException(
          'Username is required to find user in IDP',
        );
      }

      const normalizedUsername = element.username.replace(/^iranet\\/, '');

      const mappedUser = record[normalizedUsername];

      if (!mappedUser) {
        throw new BadRequestException(
          `User not found in IDP: ${normalizedUsername}`,
        );
      }

      return {
        ...element,
        mappedUser,
      };
    });
  } catch (error) {
    if (error instanceof BadRequestException) {
      throw error;
    }

    if (axios.isAxiosError(error)) {
      if (error.response) {
        throw new BadRequestException(
          error.response.data?.message || 'Failed to get users from IDP',
        );
      }

      throw error;
    }

    throw error;
  }
};
