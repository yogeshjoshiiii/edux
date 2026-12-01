import {
  Inject,
  Injectable,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isEmail } from 'class-validator';
import type { Transporter } from 'nodemailer';

type EmailConfigurationStatus = {
  configured: boolean;
  sender: string | null;
  linksConfigured: boolean;
};

export const EMAIL_TRANSPORT_FACTORY = Symbol('EMAIL_TRANSPORT_FACTORY');
export type EmailTransportFactory = (smtpUrl: string) => Transporter;

@Injectable()
export class EmailService implements OnModuleInit {
  private readonly logger = new Logger(EmailService.name);
  private transporter?: Transporter;
  private smtpUrl?: string;
  private from?: string;
  private appBaseUrl?: URL;

  constructor(
    private readonly config: ConfigService,
    @Inject(EMAIL_TRANSPORT_FACTORY)
    private readonly createTransport: EmailTransportFactory,
  ) {}

  onModuleInit(): void {
    const smtpUrl = this.config.get<string>('SMTP_URL')?.trim();
    const from = this.config.get<string>('EMAIL_FROM')?.trim();
    const publicUrl = this.config.get<string>('EDUX_PUBLIC_URL')?.trim();

    if (!smtpUrl && !from) {
      this.logger.warn(
        'Email delivery is disabled: set SMTP_URL and EMAIL_FROM to enable it.',
      );
      return;
    }
    if (!smtpUrl || !from) {
      throw new Error(
        'Invalid email configuration: SMTP_URL and EMAIL_FROM must both be set.',
      );
    }

    this.validateSmtpUrl(smtpUrl);
    this.validateSender(from);
    if (!publicUrl) {
      throw new Error(
        'Invalid email configuration: EDUX_PUBLIC_URL is required when SMTP email is enabled.',
      );
    }

    this.smtpUrl = smtpUrl;
    this.from = from;
    this.appBaseUrl = this.validatePublicUrl(publicUrl);
    this.transporter = this.createTransport(smtpUrl);
    this.logger.log(
      'Email configuration loaded. Use Super Admin settings to verify the SMTP connection.',
    );
  }

  getConfigurationStatus(): EmailConfigurationStatus {
    return {
      configured: Boolean(this.smtpUrl && this.from),
      sender: this.from ?? null,
      linksConfigured: this.appBaseUrl !== undefined,
    };
  }

  async verifyConnection(): Promise<{ verified: true }> {
    const transporter = this.requireTransporter();
    try {
      await transporter.verify();
      this.logger.log('SMTP connection verified.');
      return { verified: true };
    } catch (error) {
      this.logTransportFailure('connection verification', error);
      throw new ServiceUnavailableException({
        code: 'SMTP_CONNECTION_FAILED',
        message:
          'SMTP connection verification failed. Check the SMTP host, port, TLS mode, username, and app password.',
      });
    }
  }

  async sendTestEmail(to: string): Promise<{ sent: true }> {
    await this.send(
      'super-admin-test',
      to,
      'EDUX email configuration test',
      'This test message confirms that the EDUX email transport can deliver email.',
      '<p>This test message confirms that the EDUX email transport can deliver email.</p>',
    );
    return { sent: true };
  }

  async sendVerificationEmail(
    to: string,
    schoolName: string,
    verificationToken: string,
  ): Promise<void> {
    const url = this.appUrl(
      `/verify-school-email?token=${encodeURIComponent(verificationToken)}`,
    );
    const safeSchoolName = escapeHtml(schoolName);
    const safeUrl = escapeHtml(url);
    await this.send(
      'school-registration-verification',
      to,
      'Verify your EDUX school registration',
      `Verify the email address for ${schoolName} by opening: ${url}`,
      `<p>Verify the email address for <strong>${safeSchoolName}</strong>.</p><p><a href="${safeUrl}">Verify school email</a></p>`,
    );
  }

  async sendOwnerInvitation(
    to: string,
    schoolName: string,
    invitationToken: string,
  ): Promise<void> {
    const url = this.appUrl(
      `/accept-school-invitation?token=${encodeURIComponent(invitationToken)}`,
    );
    const safeSchoolName = escapeHtml(schoolName);
    const safeUrl = escapeHtml(url);
    await this.send(
      'school-owner-invitation',
      to,
      `Set up your ${schoolName} EDUX owner account`,
      `Your school was approved. Set up your account using: ${url}`,
      `<p>Your school <strong>${safeSchoolName}</strong> was approved.</p><p><a href="${safeUrl}">Set up your owner account</a></p>`,
    );
  }

  async sendSchoolApprovalEmail(
    to: string,
    schoolName: string,
    schoolSlug: string,
  ): Promise<void> {
    const loginUrl = this.appUrl(`/${encodeURIComponent(schoolSlug)}/login`);
    const safeSchoolName = escapeHtml(schoolName);
    const safeLoginUrl = escapeHtml(loginUrl);
    await this.send(
      'school-approved',
      to,
      `Your school is ready on EDUX: ${schoolName}`,
      `Your school has been approved. Sign in at: ${loginUrl}`,
      `<p><strong>${safeSchoolName}</strong> has been approved and is ready.</p><p><a href="${safeLoginUrl}">Open school sign-in</a></p>`,
    );
  }

  async sendRejection(
    to: string,
    schoolName: string,
    reason: string,
  ): Promise<void> {
    const safeSchoolName = escapeHtml(schoolName);
    const safeReason = escapeHtml(reason);
    await this.send(
      'school-registration-rejected',
      to,
      `School registration update: ${schoolName}`,
      `The EDUX registration for ${schoolName} was not approved: ${reason}`,
      `<p>The EDUX registration for <strong>${safeSchoolName}</strong> was not approved.</p><p>${safeReason}</p>`,
    );
  }

  async sendAdminNotification(
    to: string,
    schoolName: string,
    registrationId: string,
  ): Promise<void> {
    const url = this.appUrl('/super-admin');
    const safeSchoolName = escapeHtml(schoolName);
    const safeUrl = escapeHtml(url);
    await this.send(
      'school-registration-review',
      to,
      `School registration pending: ${schoolName}`,
      `A verified registration for ${schoolName} needs review. Registration reference: ${registrationId}.`,
      `<p>A verified registration for <strong>${safeSchoolName}</strong> needs review.</p><p><a href="${safeUrl}">Open Super Admin</a></p>`,
    );
  }

  async sendPasswordResetEmail(
    to: string,
    displayName: string,
    resetUrl: string,
  ): Promise<void> {
    const validatedUrl = this.validateActionUrl(resetUrl);
    const safeName = escapeHtml(displayName);
    await this.send(
      'password-reset',
      to,
      'Reset your EDUX password',
      `Hello ${displayName}, reset your password using: ${validatedUrl}`,
      `<p>Hello ${safeName},</p><p><a href="${escapeHtml(validatedUrl)}">Reset your EDUX password</a></p><p>If you did not request this, ignore this message.</p>`,
    );
  }

  async sendSubscriptionNotification(
    to: string,
    schoolName: string,
    status: string,
    details: string,
  ): Promise<void> {
    const safeSchoolName = escapeHtml(schoolName);
    const safeStatus = escapeHtml(status);
    const safeDetails = escapeHtml(details);
    await this.send(
      'subscription-status',
      to,
      `EDUX subscription update: ${schoolName}`,
      `The subscription for ${schoolName} is now ${status}. ${details}`,
      `<p>The subscription for <strong>${safeSchoolName}</strong> is now <strong>${safeStatus}</strong>.</p><p>${safeDetails}</p>`,
    );
  }

  private async send(
    template: string,
    to: string,
    subject: string,
    text: string,
    html: string,
  ): Promise<void> {
    const transporter = this.requireTransporter();
    try {
      await transporter.sendMail({ from: this.from, to, subject, text, html });
    } catch (error) {
      this.logTransportFailure(`delivery for ${template}`, error);
      throw new ServiceUnavailableException({
        code: 'EMAIL_DELIVERY_FAILED',
        message:
          'Email delivery failed. Check the SMTP configuration and retry the operation.',
      });
    }
  }

  private requireTransporter(): Transporter {
    if (!this.transporter || !this.from) {
      throw new ServiceUnavailableException({
        code: 'EMAIL_NOT_CONFIGURED',
        message:
          'Email delivery is disabled. Configure SMTP_URL, EMAIL_FROM, and EDUX_PUBLIC_URL, then restart the API.',
      });
    }
    return this.transporter;
  }

  private appUrl(path: string): string {
    if (!this.appBaseUrl) {
      throw new ServiceUnavailableException({
        code: 'EMAIL_LINKS_NOT_CONFIGURED',
        message: 'EDUX_PUBLIC_URL is required to send account and registration links.',
      });
    }
    return new URL(path, this.appBaseUrl).toString();
  }

  private validateActionUrl(value: string): string {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new ServiceUnavailableException(
        'A valid absolute EDUX action URL is required for this email.',
      );
    }
    if (!this.appBaseUrl || url.origin !== this.appBaseUrl.origin) {
      throw new ServiceUnavailableException(
        'The email action URL must use the configured EDUX public origin.',
      );
    }
    return url.toString();
  }

  private validateSmtpUrl(value: string): void {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new Error(
        'Invalid SMTP_URL: use smtp://host:587 or smtps://host:465, with URL-encoded credentials if needed.',
      );
    }
    if (
      !['smtp:', 'smtps:'].includes(url.protocol) ||
      !url.hostname ||
      url.hash
    ) {
      throw new Error(
        'Invalid SMTP_URL: expected smtp:// or smtps://, a mail host, and optional port and URL-encoded credentials.',
      );
    }
  }

  private validateSender(value: string): void {
    if (/[\r\n]/.test(value)) {
      throw new Error('Invalid EMAIL_FROM: sender must not contain line breaks.');
    }
    const senderMatch = value.match(/^(?:[^<>]*<([^<>]+)>|([^<>\s]+))$/);
    const address = senderMatch?.[1] ?? senderMatch?.[2];
    if (!address || !isEmail(address.trim())) {
      throw new Error(
        'Invalid EMAIL_FROM: use a valid mailbox such as EDUX <noreply@example.com>.',
      );
    }
  }

  private validatePublicUrl(value: string): URL {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new Error(
        'Invalid EDUX_PUBLIC_URL: use an absolute HTTP(S) URL.',
      );
    }
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password
    ) {
      throw new Error(
        'Invalid EDUX_PUBLIC_URL: use an absolute HTTP(S) URL without credentials.',
      );
    }
    return url;
  }

  private logTransportFailure(operation: string, error: unknown): void {
    const code =
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      typeof error.code === 'string'
        ? error.code
        : 'unknown';
    this.logger.error(`SMTP ${operation} failed (code: ${code}).`);
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character]!;
  });
}
