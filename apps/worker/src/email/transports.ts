import nodemailer from 'nodemailer';
import { Resend } from 'resend';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** One way to deliver email; chosen by EMAIL_TRANSPORT. */
export interface EmailTransport {
  send(message: EmailMessage): Promise<void>;
}

export const EMAIL_TRANSPORT = Symbol('EMAIL_TRANSPORT');

/** SMTP: Mailpit locally (catches everything, inbox at localhost:8025), or any SMTP server. */
export function smtpTransport(url: string, from: string): EmailTransport {
  const transporter = nodemailer.createTransport(url);
  return {
    async send(message) {
      await transporter.sendMail({ from, ...message });
    },
  };
}

/** Resend's HTTP API (production, SystemDesign). */
export function resendTransport(apiKey: string, from: string): EmailTransport {
  const resend = new Resend(apiKey);
  return {
    async send(message) {
      const { error } = await resend.emails.send({ from, ...message });
      if (error) {
        // Thrown so BullMQ retries with back-off (SystemDesign 5.3).
        throw new Error(`Resend rejected the email: ${error.name}: ${error.message}`);
      }
    },
  };
}

/** Top-level names reserved by RFC 2606 / RFC 6761: nobody can receive mail there. */
const RESERVED_TLDS = ['test', 'example', 'invalid', 'localhost'];

/** True for addresses that can never receive mail, such as the seeded guests' @demo.test. */
export function isUndeliverable(address: string): boolean {
  const domain = address.slice(address.lastIndexOf('@') + 1).toLowerCase();
  const tld = domain.slice(domain.lastIndexOf('.') + 1);
  return RESERVED_TLDS.includes(tld);
}

/**
 * Drops email to reserved domains instead of handing it to the provider (decision 011): demo
 * guests on the hosted site have such addresses, and bounces would hurt the sending domain.
 */
export function skipUndeliverable(
  inner: EmailTransport,
  onSkip: (to: string) => void,
): EmailTransport {
  return {
    async send(message) {
      if (isUndeliverable(message.to)) {
        onSkip(message.to);
        return;
      }
      await inner.send(message);
    },
  };
}
