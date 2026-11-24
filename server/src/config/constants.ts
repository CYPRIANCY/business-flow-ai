import { z } from 'zod';

export const SUPPORTED_CURRENCIES = [
  'NGN',
  'USD',
  'GBP',
  'EUR',
  'GHS',
  'KES',
  'ZAR',
  'AED',
] as const;

export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

export const CURRENCY_METADATA: Record<
  SupportedCurrency,
  { code: SupportedCurrency; symbol: string; name: string; locale: string }
> = {
  NGN: { code: 'NGN', symbol: '₦', name: 'Nigerian Naira', locale: 'en-NG' },
  USD: { code: 'USD', symbol: '$', name: 'US Dollar', locale: 'en-US' },
  GBP: { code: 'GBP', symbol: '£', name: 'British Pound', locale: 'en-GB' },
  EUR: { code: 'EUR', symbol: '€', name: 'Euro', locale: 'en-IE' },
  GHS: { code: 'GHS', symbol: 'GH₵', name: 'Ghanaian Cedi', locale: 'en-GH' },
  KES: { code: 'KES', symbol: 'KSh', name: 'Kenyan Shilling', locale: 'en-KE' },
  ZAR: { code: 'ZAR', symbol: 'R', name: 'South African Rand', locale: 'en-ZA' },
  AED: { code: 'AED', symbol: 'AED', name: 'UAE Dirham', locale: 'en-AE' },
};

export const DEFAULT_CURRENCY: SupportedCurrency = 'NGN';
export const DEFAULT_TIMEZONE = 'Africa/Lagos';

export const AGENCY_ENQUIRY_SOURCES = [
  'WhatsApp',
  'Instagram',
  'Referral',
  'Website',
  'LinkedIn',
  'Phone Call',
  'Email',
  'Walk-in / Event',
  'Other',
] as const;

export function isValidTimezone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const currencyCodeSchema = z.enum(SUPPORTED_CURRENCIES);
