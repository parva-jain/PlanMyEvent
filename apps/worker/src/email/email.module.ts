import { BullModule } from '@nestjs/bullmq';
import { Logger, Module } from '@nestjs/common';
import { QUEUES } from '@pme/contracts';

import { WORKER_ENV } from '../config/config.module';
import type { WorkerEnv } from '../config/env';
import { EmailCriticalProcessor } from './email.processor';
import { EMAIL_TRANSPORT, resendTransport, skipUndeliverable, smtpTransport } from './transports';

const logger = new Logger('EmailTransport');

@Module({
  imports: [BullModule.registerQueue({ name: QUEUES.emailCritical })],
  providers: [
    {
      provide: EMAIL_TRANSPORT,
      inject: [WORKER_ENV],
      useFactory: (env: WorkerEnv) =>
        env.EMAIL_TRANSPORT === 'resend'
          ? // Never the address in logs (as in the processor), only that one was skipped.
            skipUndeliverable(resendTransport(env.RESEND_API_KEY!, env.EMAIL_FROM), () =>
              logger.log('skipped email to a reserved domain'),
            )
          : // Mailpit catches everything, so demo users can still sign in locally.
            smtpTransport(env.SMTP_URL, env.EMAIL_FROM),
    },
    EmailCriticalProcessor,
  ],
})
export class EmailModule {}
