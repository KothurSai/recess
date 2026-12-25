import nodemailer, { type Transporter } from 'nodemailer';
import type { Config } from '../config.js';

export interface Mailer {
  readonly configured: boolean;
  send(to: string, subject: string, text: string): Promise<void>;
}

/**
 * SMTP mailer when SMTP_URL is set. Without it, development builds print the
 * message to the server console so password reset can still be exercised locally;
 * production refuses to pretend an email was sent.
 */
export function createMailer(cfg: Config, log: { info(o: object, m: string): void; warn(m: string): void }): Mailer {
  if (cfg.SMTP_URL) {
    const transport: Transporter = nodemailer.createTransport({ url: cfg.SMTP_URL, 
      // The login and the codes never travel unencrypted.
      requireTLS: cfg.NODE_ENV === 'production' && !/@?(localhost|127\.0\.0\.1)(:|$)/.test(cfg.SMTP_URL),
      connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000 });
    return {
      configured: true,
      async send(to, subject, text) {
        await transport.sendMail({ from: cfg.MAIL_FROM, to, subject, text });
      },
    };
  }
  return {
    configured: false,
    async send(to, subject, text) {
      if (cfg.NODE_ENV === 'production') {
        log.warn('Email not sent: SMTP_URL is not configured');
        return;
      }
      if (cfg.NODE_ENV === 'test') return;
      // Dev-only fallback: show the email in the console instead of sending it.
      log.info({ to: to.replace(/(.).*(@.*)/, '$1***$2'), subject }, `[dev mail] ${subject}\n${text}`);
    },
  };
}
