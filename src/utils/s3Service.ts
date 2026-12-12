import { S3Client, ListObjectsV2Command, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { loadAdminSession } from './authService';

export interface S3Credentials {
  access_key_id: string;
  secret_access_key: string;
  session_token: string;
  expiration: string;
}

export interface S3Sticker {
  id: string;
  name: string;
  url: string;
  format: string;
  lastModified?: Date;
  size?: number;
}

const BUCKET_NAME = 'storage-zhongli';
const STICKERS_PREFIX = 'stickers/';
const READ_CREDENTIALS_API = 'https://api.zhongli.dev/api-zhongli';
const WRITE_CREDENTIALS_API = 'https://api.zhongli.dev/write';
const R2_ACCOUNT_ID = 'b1bd54a1a5b1d7fdf30c81b985f46be6';
const R2_ENDPOINT = `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;

let readClient: S3Client | null = null;
let writeClient: S3Client | null = null;
let readCredentialsCache: S3Credentials | null = null;
let writeCredentialsCache: S3Credentials | null = null;

function credentialsAreFresh(credentials: S3Credentials | null): credentials is S3Credentials {
  return !!credentials && new Date(credentials.expiration) > new Date();
}

async function fetchCredentials(
  url: string,
  headers?: HeadersInit,
): Promise<S3Credentials> {
  const response = await fetch(url, { method: 'POST', headers });
  if (!response.ok) {
    throw new Error(`Failed to get S3 credentials (${response.status})`);
  }
  return response.json();
}

async function getReadCredentials(): Promise<S3Credentials> {
  if (credentialsAreFresh(readCredentialsCache)) {
    return readCredentialsCache;
  }
  readCredentialsCache = await fetchCredentials(READ_CREDENTIALS_API);
  return readCredentialsCache;
}

async function getWriteCredentials(): Promise<S3Credentials> {
  if (credentialsAreFresh(writeCredentialsCache)) {
    return writeCredentialsCache;
  }
  const session = loadAdminSession();
  if (!session) {
    throw new Error('Admin session required for uploads');
  }
  writeCredentialsCache = await fetchCredentials(WRITE_CREDENTIALS_API, {
    Authorization: `Bearer ${session.token}`,
  });
  return writeCredentialsCache;
}

function buildS3Client(credentials: S3Credentials): S3Client {
  return new S3Client({
    region: 'auto',
    endpoint: R2_ENDPOINT,
    forcePathStyle: true,
    credentials: {
      accessKeyId: credentials.access_key_id,
      secretAccessKey: credentials.secret_access_key,
      sessionToken: credentials.session_token,
    },
    requestChecksumCalculation: 'WHEN_REQUIRED',
  });
}

async function getReadClient(): Promise<S3Client> {
  if (!readClient || !credentialsAreFresh(readCredentialsCache)) {
    const credentials = await getReadCredentials();
    readClient = buildS3Client(credentials);
  }
  return readClient;
}

async function getWriteClient(): Promise<S3Client> {
  if (!writeClient || !credentialsAreFresh(writeCredentialsCache)) {
    const credentials = await getWriteCredentials();
    writeClient = buildS3Client(credentials);
  }
  return writeClient;
}

export async function listS3Stickers(continuationToken?: string): Promise<{
  stickers: S3Sticker[];
  nextToken?: string;
}> {
  const client = await getReadClient();

  const command = new ListObjectsV2Command({
    Bucket: BUCKET_NAME,
    Prefix: STICKERS_PREFIX,
    MaxKeys: 50,
    ContinuationToken: continuationToken,
  });

  const response = await client.send(command);

  const stickers: S3Sticker[] = await Promise.all(
    (response.Contents || [])
      .filter((obj) => obj.Key && obj.Key !== STICKERS_PREFIX)
      .map(async (obj) => {
        const key = obj.Key!;
        const fileName = key.replace(STICKERS_PREFIX, '');
        const name = fileName.substring(0, fileName.lastIndexOf('.')) || fileName;
        const format = fileName.split('.').pop() || '';

        const getCommand = new GetObjectCommand({
          Bucket: BUCKET_NAME,
          Key: key,
        });
        const signedUrl = await getSignedUrl(client, getCommand, { expiresIn: 3600 });

        return {
          id: key,
          name,
          url: signedUrl,
          format,
          lastModified: obj.LastModified,
          size: obj.Size,
        };
      }),
  );

  return {
    stickers,
    nextToken: response.NextContinuationToken,
  };
}

export async function uploadStickerToS3(file: File): Promise<S3Sticker> {
  const client = await getWriteClient();
  const key = `${STICKERS_PREFIX}${file.name}`;

  const command = new PutObjectCommand({
    Bucket: BUCKET_NAME,
    Key: key,
    Body: file,
    ContentType: file.type,
    ContentLength: file.size,
  });

  await client.send(command);

  const getCommand = new GetObjectCommand({
    Bucket: BUCKET_NAME,
    Key: key,
  });
  const signedUrl = await getSignedUrl(client, getCommand, { expiresIn: 3600 });

  const name = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
  const format = file.name.split('.').pop() || '';

  return {
    id: key,
    name,
    url: signedUrl,
    format,
    size: file.size,
  };
}
