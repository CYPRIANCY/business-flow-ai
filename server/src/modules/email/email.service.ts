import { ResendEmailProvider } from './email.provider.js';
import {
  buildPasswordResetEmail,
  buildVerificationEmail,
  buildWelcomeEmail,
} from './email.templates.js';
import type { EmailProvider, EmailSendResult } from './email.types.js';

export class EmailService {
  constructor(private readonly provider: EmailProvider = new ResendEmailProvider()) {}

  public isConfigured(): boolean {
    return this.provider.isConfigured();
  }

  public async sendVerificationEmail(params: {
    to: string;
    name: string;
    businessName: string;
    verificationUrl: string;
  }): Promise<EmailSendResult> {
    const content = buildVerificationEmail({
      name: params.name,
      businessName: params.businessName,
      verificationUrl: params.verificationUrl,
    });

    return this.provider.send({
      to: params.to,
      subject: content.subject,
      html: content.html,
      text: content.text,
    });
  }

  public async sendWelcomeEmail(params: {
    to: string;
    name: string;
    businessName: string;
  }): Promise<EmailSendResult> {
    const content = buildWelcomeEmail({
      name: params.name,
      businessName: params.businessName,
    });

    return this.provider.send({
      to: params.to,
      subject: content.subject,
      html: content.html,
      text: content.text,
    });
  }

  public async sendPasswordResetEmail(params: {
    to: string;
    name: string;
    resetUrl: string;
  }): Promise<EmailSendResult> {
    const content = buildPasswordResetEmail({
      name: params.name,
      resetUrl: params.resetUrl,
    });

    return this.provider.send({
      to: params.to,
      subject: content.subject,
      html: content.html,
      text: content.text,
    });
  }
}

export const defaultEmailService = new EmailService();
