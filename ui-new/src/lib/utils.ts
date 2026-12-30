import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatLatency(ms: number): string {
  if (!ms || ms <= 0) return '-';
  return `${ms}ms`;
}

export function formatAddress(address: string): string {
  if (address.includes(':') && address.length > 25) {
    const parts = address.split('/');
    const ip = parts[0];
    const port = parts.length > 1 ? `/${parts[1]}` : '';
    if (ip.length > 15) {
      return `${ip.substring(0, 8)}...${ip.substring(ip.length - 8)}${port}`;
    }
  }
  return address;
}

export function formatRelativeTime(
  timestamp: number,
  translate: (key: string) => string,
): string {
  if (!timestamp || timestamp <= 0) return translate('common.time.never');
  const diff = Date.now() - timestamp;
  if (diff < 1000) return translate('common.time.justNow');
  if (diff < 60000) {
    return `${Math.floor(diff / 1000)}${translate('common.time.seconds')} ${translate('common.time.ago')}`;
  }
  if (diff < 3600000) {
    return `${Math.floor(diff / 60000)}${translate('common.time.minutes')} ${translate('common.time.ago')}`;
  }
  if (diff < 86400000) {
    return `${Math.floor(diff / 3600000)}${translate('common.time.hours')} ${translate('common.time.ago')}`;
  }
  return `${Math.floor(diff / 86400000)}${translate('common.time.days')} ${translate('common.time.ago')}`;
}

export const STORAGE_KEYS = {
  THEME: 'ZeroTierForKSU.theme',
  LOCALE: 'ZeroTierForKSU.locale',
  DEBUG_MODE: 'ZeroTierForKSU.debugMode',
  NODE_ID: 'ZeroTierForKSU.nodeId',
  MEMBER_NAMES: 'ZeroTierForKSU.member_names',
} as const;

export function getStorageItem(key: string, ...fallbackKeys: string[]): string | null {
  if (typeof localStorage === 'undefined') return null;
  const val = localStorage.getItem(key);
  if (val !== null) return val;
  for (const fallbackKey of fallbackKeys) {
    if (!fallbackKey) continue;
    const fallbackVal = localStorage.getItem(fallbackKey);
    if (fallbackVal !== null) {
      try {
        localStorage.setItem(key, fallbackVal);
      } catch {}
      return fallbackVal;
    }
  }
  return null;
}
