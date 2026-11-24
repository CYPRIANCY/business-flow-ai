function escapeHtml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function getFirstName(fullName: string): string {
  const trimmed = fullName.trim();
  if (!trimmed) return 'there';
  return trimmed.split(/\s+/)[0] || 'there';
}

export function buildVerificationEmail(params: {
  name: string;
  businessName: string;
  verificationUrl: string;
}) {
  const firstName = getFirstName(params.name);
  const safeFirstName = escapeHtml(firstName);
  const safeBusinessName = escapeHtml(params.businessName);
  const safeUrl = escapeHtml(params.verificationUrl);

  const subject = 'Verify your email address for BusinessFlow AI';

  const text = [
    `Hi ${firstName},`,
    '',
    `Thanks for registering ${params.businessName} on BusinessFlow AI.`,
    'Please verify your email address by opening the link below (valid for 24 hours):',
    params.verificationUrl,
    '',
    'If you did not create this account, you can safely ignore this email.',
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; color: #0f172a; line-height: 1.6; max-width: 560px;">
      <h2 style="color: #0d9488; margin-bottom: 12px;">Verify your email address</h2>
      <p>Hi ${safeFirstName},</p>
      <p>Thanks for registering <strong>${safeBusinessName}</strong> on BusinessFlow AI.</p>
      <p>Please confirm your email address to activate your workspace (this link expires in 24 hours):</p>
      <p style="margin: 24px 0;">
        <a href="${safeUrl}" style="background-color: #0d9488; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 6px; display: inline-block; font-weight: 600;">
          Verify Email Address
        </a>
      </p>
      <p style="font-size: 13px; color: #475569;">If the button does not work, copy and paste this link into your browser:<br />${safeUrl}</p>
      <p style="font-size: 13px; color: #64748b;">If you did not create this account, you can safely ignore this message.</p>
    </div>
  `.trim();

  return { subject, text, html };
}

export function buildWelcomeEmail(params: {
  name: string;
  businessName: string;
}) {
  const firstName = getFirstName(params.name);
  const safeFirstName = escapeHtml(firstName);
  const safeBusinessName = escapeHtml(params.businessName);

  const subject = 'Welcome to BusinessFlow AI';

  const text = [
    `Hi ${firstName},`,
    '',
    'Thank you for joining BusinessFlow AI, and welcome to your new workspace for ' +
      `${params.businessName}!`,
    '',
    'BusinessFlow AI helps small marketing and service agencies stay organized by keeping ' +
      'customers, enquiries, tasks, and follow-ups in one reliable place.',
    '',
    'We are glad to have you with us.',
    '',
    'Warm regards,',
    'The BusinessFlow AI Team',
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; color: #0f172a; line-height: 1.6; max-width: 560px;">
      <h2 style="color: #0d9488; margin-bottom: 12px;">Welcome to BusinessFlow AI</h2>
      <p>Hi ${safeFirstName},</p>
      <p>Thank you for joining BusinessFlow AI, and welcome to your newly created workspace for <strong>${safeBusinessName}</strong>.</p>
      <p>BusinessFlow AI is built to help small marketing and service agencies organize customers, track enquiries, manage daily tasks, and stay on top of follow-ups in one reliable place.</p>
      <p>Your email is verified and your account is ready to sign in.</p>
      <p style="margin-top: 24px;">Warm regards,<br /><strong>The BusinessFlow AI Team</strong></p>
    </div>
  `.trim();

  return { subject, text, html };
}

export function buildPasswordResetEmail(params: {
  name: string;
  resetUrl: string;
}) {
  const firstName = getFirstName(params.name);
  const safeFirstName = escapeHtml(firstName);
  const safeUrl = escapeHtml(params.resetUrl);

  const subject = 'Reset your password for BusinessFlow AI';

  const text = [
    `Hi ${firstName},`,
    '',
    'We received a request to reset the password for your BusinessFlow AI account.',
    'Open the link below to choose a new password (this link expires in 1 hour and can only be used once):',
    params.resetUrl,
    '',
    'If you did not request a password reset, you can safely ignore this email and your password will remain unchanged.',
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; color: #0f172a; line-height: 1.6; max-width: 560px;">
      <h2 style="color: #0d9488; margin-bottom: 12px;">Reset your password</h2>
      <p>Hi ${safeFirstName},</p>
      <p>We received a request to reset the password for your BusinessFlow AI account.</p>
      <p>Use the button below to choose a new password. This link expires after <strong>1 hour</strong> and can only be used once:</p>
      <p style="margin: 24px 0;">
        <a href="${safeUrl}" style="background-color: #0d9488; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 6px; display: inline-block; font-weight: 600;">
          Reset Password
        </a>
      </p>
      <p style="font-size: 13px; color: #475569;">If the button does not work, copy and paste this link into your browser:<br />${safeUrl}</p>
      <p style="font-size: 13px; color: #64748b;">If you did not request a password reset, you can safely ignore this message. Your password will remain unchanged.</p>
    </div>
  `.trim();

  return { subject, text, html };
}
