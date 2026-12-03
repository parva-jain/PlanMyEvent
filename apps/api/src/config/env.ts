import { defineEnv, devDefault, envSchemas } from '@pme/config';
import { LOCAL_DATABASE_URL } from '@pme/db';
import { z } from 'zod';

export function loadApiEnv(source: Record<string, string | undefined> = process.env) {
  const nodeEnv = source.NODE_ENV;
  return defineEnv(
    {
      NODE_ENV: envSchemas.nodeEnv,
      PORT: envSchemas.port(4000),
      LOG_LEVEL: envSchemas.logLevel,
      DATABASE_URL: devDefault(envSchemas.postgresUrl, LOCAL_DATABASE_URL, nodeEnv),
      REDIS_URL: devDefault(envSchemas.redisUrl, 'redis://localhost:6379', nodeEnv),
      WEB_ORIGIN: devDefault(envSchemas.url, 'http://localhost:3000', nodeEnv),
      /** This API's own public URL: Better Auth's base URL and the OAuth callback host. */
      API_URL: devDefault(envSchemas.url, 'http://localhost:4000', nodeEnv),
      /** Signs session cookies. At least 32 characters; rotate by redeploying (sessions end). */
      BETTER_AUTH_SECRET: devDefault(
        z.string().min(32),
        'local-development-secret-not-for-production',
        nodeEnv,
      ),
      /**
       * Derives invitation links (APIDesign "Link tokens"). At least 32 characters; changing it
       * breaks every link already shared.
       */
      INVITATION_LINK_KEY: devDefault(
        z.string().min(32),
        'local-development-invitation-key-not-for-production',
        nodeEnv,
      ),
      /**
       * Cloudflare Turnstile's secret for the public registration form. The default is
       * Cloudflare's always-pass test secret: then no call is made (development and tests).
       */
      TURNSTILE_SECRET_KEY: devDefault(
        z.string().min(1),
        '1x0000000000000000000000000000000AA',
        nodeEnv,
      ),
      /** Object storage: Cloudflare R2 in production, SeaweedFS locally (decision 008). */
      S3_ENDPOINT: devDefault(envSchemas.url, 'http://localhost:8333', nodeEnv),
      /** `auto` for R2. */
      S3_REGION: z.string().min(1).default('us-east-1'),
      S3_ACCESS_KEY_ID: devDefault(z.string().min(1), 'pme-local-access', nodeEnv),
      S3_SECRET_ACCESS_KEY: devDefault(z.string().min(1), 'pme-local-secret', nodeEnv),
      /** Gallery photos (readable by anyone, behind the CDN) and receipts (signed URLs only). */
      S3_PUBLIC_BUCKET: z.string().min(1).default('pme-public'),
      S3_PRIVATE_BUCKET: z.string().min(1).default('pme-private'),
      /** Where public files are read from: the CDN in front of the public bucket. */
      MEDIA_PUBLIC_URL: devDefault(envSchemas.url, 'http://localhost:8333/pme-public', nodeEnv),
      /** Google sign-in is on only when both are set. */
      GOOGLE_CLIENT_ID: z.string().optional(),
      GOOGLE_CLIENT_SECRET: z.string().optional(),
      /**
       * Header carrying the visitor's address from the proxy in front (`cf-connecting-ip`
       * behind Cloudflare). Unset: X-Forwarded-For with one trusted hop.
       */
      CLIENT_IP_HEADER: z
        .string()
        .regex(/^[A-Za-z0-9-]+$/)
        .optional(),
      SHUTDOWN_GRACE_SECONDS: z.coerce.number().int().min(0).max(60).default(0),
      SENTRY_DSN: z.url().optional(),
      SENTRY_ENVIRONMENT: z.string().optional(),
    },
    source,
  );
}

export type ApiEnv = ReturnType<typeof loadApiEnv>;
