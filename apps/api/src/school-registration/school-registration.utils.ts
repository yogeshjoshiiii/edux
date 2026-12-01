import { BadRequestException } from '@nestjs/common';
import { domainToASCII } from 'node:url';
import { isIP } from 'node:net';
import { createHash, randomBytes } from 'node:crypto';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function makeRegistrationKey(
  schoolEmail: string,
  administratorEmail: string,
  officialWebsite?: string,
): string {
  const website = officialWebsite
    ? normalizeDomain(new URL(officialWebsite).hostname)
    : '';
  return createHash('sha256')
    .update(
      `${normalizeEmail(schoolEmail)}|${normalizeEmail(administratorEmail)}|${website}`,
    )
    .digest('hex');
}

export function createSchoolSlug(name: string): string {
  const base =
    name
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 54) || 'school';
  return `${base}-${randomBytes(3).toString('hex')}`;
}

export function normalizeDomain(input: string): string {
  const value = input.trim().toLowerCase();
  let hostname: string;

  try {
    const url = new URL(value.includes('://') ? value : `https://${value}`);
    if (
      url.username ||
      url.password ||
      url.port ||
      (url.pathname !== '/' && url.pathname !== '') ||
      url.search ||
      url.hash
    ) {
      throw new Error('URL contains more than a domain.');
    }
    hostname = domainToASCII(url.hostname);
  } catch {
    throw new BadRequestException('Enter a valid domain name without a path.');
  }

  if (
    !hostname ||
    hostname.length > 253 ||
    !hostname.includes('.') ||
    hostname.endsWith('.') ||
    hostname === 'localhost' ||
    isIP(hostname) !== 0 ||
    !hostname
      .split('.')
      .every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
  ) {
    throw new BadRequestException('Enter a public DNS domain name.');
  }

  return hostname;
}

export function createVerificationToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function escapeHtml(value: string): string {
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
