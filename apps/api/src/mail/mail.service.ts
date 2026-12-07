import { Injectable } from '@nestjs/common';
import { createTransport } from 'nodemailer';
import { requiredEnv } from '../common/env';

@Injectable()
export class MailService {
  private readonly transport = createTransport({
    host: requiredEnv('SMTP_HOST'),
    port: Number(requiredEnv('SMTP_PORT')),
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
      : undefined,
  });
  private readonly from = process.env.MAIL_FROM ?? 'WebDent <no-reply@webdent.local>';

  async send(to: string, subject: string, text: string) {
    await this.transport.sendMail({ from: this.from, to, subject, text });
  }
}
