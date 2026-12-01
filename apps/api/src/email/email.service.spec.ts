import { ServiceUnavailableException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { EmailService, type EmailTransportFactory } from './email.service.js';

function createService(
  values: Record<string, string | undefined>,
  transport: { verify: ReturnType<typeof vi.fn>; sendMail: ReturnType<typeof vi.fn> },
) {
  const config = {
    get: vi.fn((key: string) => values[key]),
  };
  const createTransport = vi.fn(
    () => transport as unknown as ReturnType<EmailTransportFactory>,
  );
  const service = new EmailService(
    config as never,
    createTransport as EmailTransportFactory,
  );
  return { service, createTransport };
}

const configuredValues = {
  SMTP_URL: 'smtps://mailer:private-password@smtp.example.test:465',
  EMAIL_FROM: 'EDUX <noreply@example.test>',
  EDUX_PUBLIC_URL: 'https://edux.example.test',
};

describe('EmailService', () => {
  it('allows email to be disabled but rejects partial configuration', () => {
    const disabled = createService({}, {
      verify: vi.fn(),
      sendMail: vi.fn(),
    });
    expect(() => disabled.service.onModuleInit()).not.toThrow();
    expect(disabled.service.getConfigurationStatus()).toEqual({
      configured: false,
      sender: null,
      linksConfigured: false,
    });

    const partial = createService(
      { SMTP_URL: configuredValues.SMTP_URL },
      { verify: vi.fn(), sendMail: vi.fn() },
    );
    expect(() => partial.service.onModuleInit()).toThrow(
      'SMTP_URL and EMAIL_FROM must both be set',
    );
  });

  it('validates SMTP configuration without logging or returning credentials', () => {
    const invalid = createService(
      { ...configuredValues, SMTP_URL: 'https://smtp.example.test' },
      { verify: vi.fn(), sendMail: vi.fn() },
    );
    expect(() => invalid.service.onModuleInit()).toThrow('Invalid SMTP_URL');

    const valid = createService(configuredValues, {
      verify: vi.fn().mockResolvedValue(true),
      sendMail: vi.fn().mockResolvedValue({ messageId: 'message-1' }),
    });
    valid.service.onModuleInit();
    expect(valid.service.getConfigurationStatus()).toEqual({
      configured: true,
      sender: configuredValues.EMAIL_FROM,
      linksConfigured: true,
    });
    expect(JSON.stringify(valid.service.getConfigurationStatus())).not.toContain(
      'private-password',
    );

    const invalidSender = createService(
      { ...configuredValues, EMAIL_FROM: 'EDUX <bad-address>' },
      { verify: vi.fn(), sendMail: vi.fn() },
    );
    expect(() => invalidSender.service.onModuleInit()).toThrow(
      'Invalid EMAIL_FROM',
    );
  });

  it('verifies SMTP only when explicitly requested and maps provider errors', async () => {
    const transport = {
      verify: vi.fn().mockRejectedValue(Object.assign(new Error('private-password'), {
        code: 'EAUTH',
      })),
      sendMail: vi.fn(),
    };
    const { service, createTransport } = createService(configuredValues, transport);
    service.onModuleInit();

    await expect(service.verifyConnection()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(createTransport).toHaveBeenCalledOnce();
    expect(transport.verify).toHaveBeenCalledOnce();
  });

  it('sends an explicit test message without exposing SMTP settings', async () => {
    const transport = {
      verify: vi.fn(),
      sendMail: vi.fn().mockResolvedValue({ messageId: 'message-1' }),
    };
    const { service } = createService(configuredValues, transport);
    service.onModuleInit();

    await expect(service.sendTestEmail('admin@example.test')).resolves.toEqual({
      sent: true,
    });
    expect(transport.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: configuredValues.EMAIL_FROM,
        to: 'admin@example.test',
        subject: 'EDUX email configuration test',
      }),
    );
  });

  it('escapes template content and refuses password-reset links outside EDUX', async () => {
    const transport = {
      verify: vi.fn(),
      sendMail: vi.fn().mockResolvedValue({ messageId: 'message-1' }),
    };
    const { service } = createService(configuredValues, transport);
    service.onModuleInit();

    await service.sendVerificationEmail(
      'admin@example.test',
      '<Sunrise & School>',
      'token',
    );
    expect(transport.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        html: expect.stringContaining('&lt;Sunrise &amp; School&gt;'),
      }),
    );

    await expect(
      service.sendPasswordResetEmail(
        'admin@example.test',
        'Admin',
        'https://attacker.example/reset',
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(transport.sendMail).toHaveBeenCalledOnce();
  });
});
