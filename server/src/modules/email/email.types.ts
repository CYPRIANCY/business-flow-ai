export interface EmailSendResult {
  delivered: boolean;
  messageId?: string;
  errorCode?: string;
  errorMessage?: string;
}

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface EmailProvider {
  readonly name: string;
  isConfigured(): boolean;
  send(message: EmailMessage): Promise<EmailSendResult>;
}
