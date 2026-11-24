import type { EmailMessage, EmailProvider, EmailSendResult } from './email.types.js';

export class ResendEmailProvider implements EmailProvider {
  public readonly name = 'resend';

  private getConfig() {
    const apiKey = process.env.RESEND_API_KEY?.trim();
    const from = process.env.EMAIL_FROM?.trim();
    const replyTo = process.env.EMAIL_REPLY_TO?.trim();
    return { apiKey, from, replyTo };
  }

  public isConfigured(): boolean {
    const { apiKey, from } = this.getConfig();
    return Boolean(apiKey && from);
  }

  public async send(message: EmailMessage): Promise<EmailSendResult> {
    const { apiKey, from, replyTo } = this.getConfig();
    if (!apiKey || !from) {
      return {
        delivered: false,
        errorCode: 'EMAIL_PROVIDER_NOT_CONFIGURED',
        errorMessage: 'Transactional email provider credentials are not configured.',
      };
    }

    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [message.to],
          subject: message.subject,
          html: message.html,
          text: message.text,
          ...(replyTo ? { reply_to: replyTo } : {}),
        }),
        signal: AbortSignal.timeout(10000),
      });

      const bodyText = await response.text();
      let parsed: { id?: unknown; name?: unknown } | null = null;
      try {
        parsed = bodyText ? (JSON.parse(bodyText) as { id?: unknown; name?: unknown }) : null;
      } catch {
        parsed = null;
      }

      if (!response.ok) {
        return {
          delivered: false,
          errorCode: `HTTP_${response.status}`,
          errorMessage: 'Email provider rejected the message request.',
        };
      }

      if (!parsed || typeof parsed.id !== 'string' || parsed.id.trim().length === 0) {
        return {
          delivered: false,
          errorCode: 'MISSING_PROVIDER_MESSAGE_ID',
          errorMessage: 'Email provider response did not include a confirmed message ID.',
        };
      }

      return {
        delivered: true,
        messageId: parsed.id,
      };
    } catch (err) {
      return {
        delivered: false,
        errorCode: err instanceof Error && err.name === 'TimeoutError' ? 'PROVIDER_TIMEOUT' : 'PROVIDER_NETWORK_ERROR',
        errorMessage: 'Unable to reach transactional email provider.',
      };
    }
  }
}
