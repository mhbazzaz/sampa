import axios, { AxiosInstance } from 'axios';
import { existsSync, readFileSync } from 'fs';
import * as https from 'https';
import { resolve } from 'path';

const certPath = resolve(
  __dirname,
  '../../../',
  'ssl',
  'secuscope.iranet.net.pem',
);

let httpsAgent: https.Agent | undefined;

if (existsSync(certPath)) {
  try {
    httpsAgent = new https.Agent({
      ca: readFileSync(certPath),
    });
    console.log('Custom CA certificate loaded into HTTP client.');
  } catch (err) {
    console.error('Failed to load certificate:', err);
  }
}

const httpClient: AxiosInstance = axios.create({
  httpsAgent,
});

export default httpClient;
