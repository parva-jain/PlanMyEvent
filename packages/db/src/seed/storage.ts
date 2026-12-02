import { DeleteObjectsCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

/** The bit of object storage the seed needs: put the demo photos, remove old demo files. */
export interface SeedStorage {
  put(bucket: 'public' | 'private', key: string, body: Buffer, contentType: string): Promise<void>;
  remove(bucket: 'public' | 'private', keys: string[]): Promise<void>;
}

export interface SeedStorageEnv {
  S3_ENDPOINT: string;
  S3_REGION: string;
  S3_ACCESS_KEY_ID: string;
  S3_SECRET_ACCESS_KEY: string;
  S3_PUBLIC_BUCKET: string;
  S3_PRIVATE_BUCKET: string;
}

/** S3-compatible storage (SeaweedFS locally, R2 hosted), configured like the worker's. */
export function s3SeedStorage(env: SeedStorageEnv): SeedStorage {
  const client = new S3Client({
    endpoint: env.S3_ENDPOINT,
    region: env.S3_REGION,
    credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
    forcePathStyle: true,
    requestChecksumCalculation: 'WHEN_REQUIRED',
  });
  const bucketOf = (bucket: 'public' | 'private') =>
    bucket === 'public' ? env.S3_PUBLIC_BUCKET : env.S3_PRIVATE_BUCKET;
  return {
    async put(bucket, key, body, contentType) {
      await client.send(
        new PutObjectCommand({
          Bucket: bucketOf(bucket),
          Key: key,
          Body: body,
          ContentType: contentType,
        }),
      );
    },
    async remove(bucket, keys) {
      for (let start = 0; start < keys.length; start += 1000) {
        await client.send(
          new DeleteObjectsCommand({
            Bucket: bucketOf(bucket),
            Delete: {
              Objects: keys.slice(start, start + 1000).map((Key) => ({ Key })),
              Quiet: true,
            },
          }),
        );
      }
    },
  };
}
