import {
  ASSET_MANAGEMENT_SERVICE_URL,
  ASSET_SERVICE_INTERNAL_TOKEN,
} from 'src/common/constants';
import { IApiResponse, IAssetVersion } from 'src/common/interfaces';
import { BadRequestException, Injectable } from '@nestjs/common';
import httpClient from 'src/common/helpers/http-client';
import axios, { AxiosRequestConfig } from 'axios';
import { Vault } from 'src/vault/vault';

@Injectable()
export class HttpService {
  async getAssetVersionByBaseline(baseline: string, referenceId: string) {
    const [assetServiceUrl, assetInternalToken] = await Promise.all([
      this.getAssetServiceUrl(),
      this.getAssetInternalToken(),
    ]);

    const url = `${assetServiceUrl}/asset-management/api/v1/asset/version/get-by-baseline`;
    const body = { baseline, referenceId };
    const headers = {
      'x-internal-communication-token': assetInternalToken,
      accept: '*/*',
    };
    const config: AxiosRequestConfig = { headers };

    const res = await this.post<IAssetVersion>(url, body, config);

    return res?.data;
  }

  private async post<T>(url: string, body: any, config: AxiosRequestConfig) {
    try {
      const { data } = await httpClient.post<IApiResponse<T>>(
        url,
        body,
        config,
      );

      return data;
    } catch (error) {
      this.handleAxiosException(error);
    }
  }

  private async get<T>(url: string, config: AxiosRequestConfig) {
    try {
      const { data } = await httpClient.get<IApiResponse<T>>(url, config);

      return data;
    } catch (error) {
      this.handleAxiosException(error);
    }
  }

  private handleAxiosException(error: any): void {
    if (axios.isAxiosError(error)) {
      if (typeof error.response?.data?.detail === 'string') {
        throw new BadRequestException([error.response.data.detail]);
      } else if (Array.isArray(error.response?.data?.detail)) {
        throw new BadRequestException(error.response.data.detail);
      }
    }
    throw error;
  }

  private async getAssetInternalToken(): Promise<string> {
    return Vault.instance.get(ASSET_SERVICE_INTERNAL_TOKEN, 'share');
  }

  private async getAssetServiceUrl(): Promise<string> {
    return Vault.instance.get(ASSET_MANAGEMENT_SERVICE_URL);
  }
}
