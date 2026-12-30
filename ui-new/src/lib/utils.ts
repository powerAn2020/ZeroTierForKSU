import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function afterNextPaint(cb: () => void): () => void {
  let raf2 = 0;
  const raf1 = requestAnimationFrame(() => {
    raf2 = requestAnimationFrame(cb);
  });
  return () => {
    cancelAnimationFrame(raf1);
    if (raf2) cancelAnimationFrame(raf2);
  };
}

export function formatLatency(ms: number): string {
  if (!ms || ms <= 0) return '-';
  return `${ms}ms`;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback for WebView environments without Clipboard API permission
  }
  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function formatApiError(
  error: unknown,
  translate: (key: string) => string,
): string {
  const msg = error instanceof Error ? error.message : String(error ?? '');
  if (msg.includes('SERVICE_NOT_RUNNING')) {
    return translate('common.serviceNotRunning');
  }
  return msg;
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
