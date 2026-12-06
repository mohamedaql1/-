export const SQM_PER_FEDDAN = 4200.83;
export const QIRATS_PER_FEDDAN = 24;
export const SQM_PER_QIRAT = SQM_PER_FEDDAN / QIRATS_PER_FEDDAN;

/**
 * Normalize Arabic text for smart search:
 * أ إ آ -> ا
 * ى -> ي
 * ة -> ه
 * removes tashkeel / diacritics
 */
export function normalizeArabic(input: string | undefined | null): string {
  if (!input) return '';
  return input
    .toString()
    .trim()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function arabicIncludes(haystack: string | undefined | null, needle: string): boolean {
  const n = normalizeArabic(needle);
  if (!n) return true;
  return normalizeArabic(haystack).includes(n);
}

/**
 * Format currency in EGP with Latin digits and Arabic comma separator
 */
export function formatEGP(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
  return `${Math.round(amount).toLocaleString('en-US')} ج.م`;
}

export function formatNumber(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return val.toLocaleString('en-US');
}

/**
 * Format ISO date string in Africa/Cairo timezone as dd/MM/yyyy with Latin digits
 */
export function formatCairoDate(iso: string | undefined | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Cairo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

export function formatCairoDateTime(iso: string | undefined | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Cairo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}

export function getCairoTodayDate(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

export function getCairoMonthPrefix(): string {
  return getCairoTodayDate().slice(0, 7);
}

export function calcLandMetrics(feddan: number, qirat: number) {
  const safeFeddan = Math.max(0, Number(feddan) || 0);
  const safeQirat = Math.max(0, Number(qirat) || 0);
  const totalQirats = safeFeddan * QIRATS_PER_FEDDAN + safeQirat;
  const approxSqm = Math.round(totalQirats * SQM_PER_QIRAT);
  return { totalQirats, approxSqm };
}

export function formatWhatsAppUrl(phone: string | undefined): string {
  if (!phone) return '#';
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('01') && digits.length === 11) {
    digits = `2${digits}`;
  } else if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  return `https://wa.me/${digits}`;
}

export const UNIT_TYPE_LABELS: Record<string, string> = {
  apartment: 'شقة',
  land: 'أرض زراعية',
  shop: 'محل تجاري',
  villa: 'فيلا / منزل',
};

export const UNIT_PURPOSE_LABELS: Record<string, string> = {
  sale: 'للبيع',
  rent: 'للإيجار',
};
