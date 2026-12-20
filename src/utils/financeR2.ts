import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { fetchFinanceWriteCredentials, type FinanceCredentials } from './financeApi';

const BUCKET_NAME = 'storage-zhongli';
const FINANCE_PREFIX = 'finance/';
const R2_ACCOUNT_ID = 'b1bd54a1a5b1d7fdf30c81b985f46be6';
const R2_ENDPOINT = `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;

let writeClient: S3Client | null = null;
let writeCredentialsCache: FinanceCredentials | null = null;

function credentialsAreFresh(credentials: FinanceCredentials | null): credentials is FinanceCredentials {
  return !!credentials && new Date(credentials.expiration) > new Date();
}

function buildS3Client(credentials: FinanceCredentials): S3Client {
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

async function getWriteClient(): Promise<S3Client> {
  if (!writeClient || !credentialsAreFresh(writeCredentialsCache)) {
    writeCredentialsCache = await fetchFinanceWriteCredentials();
    writeClient = buildS3Client(writeCredentialsCache);
  }
  return writeClient;
}

export function buildFinanceObjectKey(filename: string, contentSha256: string): string {
  const year = new Date().getUTCFullYear();
  const safeName = filename.replace(/[^\w.\-()+ ]+/g, '_').slice(0, 180);
  return `${FINANCE_PREFIX}statements/${year}/${contentSha256.slice(0, 16)}/${safeName}`;
}

export async function uploadFinancePdf(params: {
  file: File | Blob;
  filename: string;
  contentSha256: string;
}): Promise<string> {
  const key = buildFinanceObjectKey(params.filename, params.contentSha256);
  const client = await getWriteClient();
  const body = params.file instanceof Blob ? params.file : new Blob([params.file]);

  await client.send(
    new PutObjectCommand({
      Bucket: BUCKET_NAME,
      Key: key,
      Body: body,
      ContentType: 'application/pdf',
    }),
  );

  return key;
}
