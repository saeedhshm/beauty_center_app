import type { ApprovalStatus, BookingStatus } from '../api/types';
import type { PaymentStatus } from '../api/payments';
import { getActiveLocale, translate, type Locale } from '../i18n/translations';

function intlLocale(locale: Locale): string {
  return locale === 'ar' ? 'ar-EG' : 'en-GB';
}

/** Amounts arrive as decimal strings from the server and are never recomputed here. */
export function formatMoney(amount: string, currency: string): string {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) return `${amount} ${currency}`;
  try {
    return new Intl.NumberFormat(intlLocale(getActiveLocale()), { style: 'currency', currency }).format(numeric);
  } catch {
    return `${amount} ${currency}`;
  }
}

export function formatCommissionRate(rate: string): string {
  const numeric = Number(rate);
  if (!Number.isFinite(numeric)) return rate;
  return new Intl.NumberFormat(intlLocale(getActiveLocale()), { style: 'percent', maximumFractionDigits: 4 }).format(numeric / 100);
}

/** Booking snapshots specify their zone; operational dates use Cairo. */
export function formatDateTime(iso: string | null, timeZone = 'Africa/Cairo'): string {
  if (!iso) return '—';
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return iso;
  return new Intl.DateTimeFormat(intlLocale(getActiveLocale()), {
    dateStyle: 'medium', timeStyle: 'short', timeZone,
  }).format(new Date(time));
}

/** Older finance responses omit the snapshot zone; UTC still identifies the exact instant. */
export function formatBookingTime(startsAt: string, timeZone = 'UTC', endsAt?: string): string {
  const start = formatDateTime(startsAt, timeZone);
  const period = endsAt ? `${start} - ${formatDateTime(endsAt, timeZone)}` : start;
  return `${period} (${timeZone})`;
}

export function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return iso;
  return new Intl.DateTimeFormat(intlLocale(getActiveLocale()), {
    dateStyle: 'medium', timeZone: 'Africa/Cairo',
  }).format(new Date(time));
}

const bookingStatusLabels: Record<BookingStatus, string> = {
  pending: 'بانتظار قبول الخبيرة',
  accepted: 'مقبول، بانتظار الدفع',
  confirmed: 'مؤكد ومدفوع',
  completed: 'مكتمل',
  rejected: 'مرفوض',
  cancelled: 'ملغى',
  expired: 'انتهت المهلة',
};

export const BOOKING_STATUS_LABELS = new Proxy(bookingStatusLabels, {
  get: (target, property: BookingStatus) => translate(getActiveLocale(), target[property]),
});

const approvalStatusLabels: Record<ApprovalStatus, string> = {
  pending: 'بانتظار الاعتماد',
  approved: 'معتمدة',
  suspended: 'موقوفة',
};

export const APPROVAL_STATUS_LABELS = new Proxy(approvalStatusLabels, {
  get: (target, property: ApprovalStatus) => translate(getActiveLocale(), target[property]),
});

const paymentStatusLabels: Record<PaymentStatus, string> = {
  pending: 'بانتظار الدفع',
  paid: 'مدفوعة',
  failed: 'فاشلة',
  refunded: 'مستردة',
};

export const PAYMENT_STATUS_LABELS = new Proxy(paymentStatusLabels, {
  get: (target, property: PaymentStatus) => translate(getActiveLocale(), target[property]),
});

export function paymentStatusTone(status: PaymentStatus): StatusTone {
  switch (status) {
    case 'paid':
      return 'success';
    case 'pending':
      return 'warning';
    case 'failed':
    case 'refunded':
      return 'error';
  }
}

export type StatusTone = 'default' | 'primary' | 'success' | 'warning' | 'error' | 'info';

export function bookingStatusTone(status: BookingStatus): StatusTone {
  switch (status) {
    case 'confirmed':
    case 'completed':
      return 'success';
    case 'pending':
    case 'accepted':
      return 'warning';
    case 'expired':
      return 'info';
    case 'rejected':
    case 'cancelled':
      return 'error';
  }
}

export function approvalStatusTone(status: ApprovalStatus): StatusTone {
  switch (status) {
    case 'approved':
      return 'success';
    case 'pending':
      return 'warning';
    case 'suspended':
      return 'error';
  }
}

const CONFLICT_CODES = new Set([
  'SLOT_TAKEN',
  'INVALID_TRANSITION',
  'BOOKING_EXPIRED',
  'EXPERT_NOT_APPROVED',
  'CITY_UNAVAILABLE',
  'CITY_IN_USE',
  'CITY_MUST_BE_INACTIVE',
  'LAUNCH_CITY_PROTECTED',
  'SERVICE_UNAVAILABLE',
  'PAYMENT_ALREADY_SETTLED',
  'BOOKING_ALREADY_PAID_OUT',
  'BOOKING_IN_PAYOUT',
  'AMOUNT_MISMATCH',
]);

export function isConflictCode(code: string | undefined): boolean {
  return code !== undefined && CONFLICT_CODES.has(code);
}

/** Friendly Arabic message for operational errors; falls back to the server message. */
export function describeApiError(code: string | undefined, fallback: string): string {
  const locale = getActiveLocale();
  switch (code) {
    case 'BOOKING_EXPIRED':
      return translate(locale, 'انتهت مهلة الحجز. حدّث الصفحة للاطّلاع على حالته.');
    case 'BOOKING_ALREADY_PAID_OUT':
      return translate(locale, 'أحد الحجوزات مُدرج بالفعل في تحويل آخر. حدّث الصفحة لمراجعة التحويلات.');
    case 'BOOKING_IN_PAYOUT':
      return translate(locale, 'الحجز مُدرج في تحويل مسجّل. راجع التحويل قبل المتابعة.');
    case 'AMOUNT_MISMATCH':
      return translate(locale, 'مبلغ الدفعة لا يطابق المبلغ المسجّل. راجع تفاصيل الدفعة قبل المتابعة.');
    case 'INVALID_TRANSITION':
      return translate(locale, 'تغيّرت الحالة. حدّث الصفحة قبل المحاولة مجددًا.');
    case 'SLOT_TAKEN':
      return translate(locale, 'لم يعد الموعد متاحًا. حدّث الصفحة للاطّلاع على حالة الحجز.');
    case 'EXPERT_NOT_APPROVED':
      return translate(locale, 'لم تُعتمد الخبيرة حاليًا. راجع حالة اعتمادها.');
    case 'PAYMENT_ALREADY_SETTLED':
      return translate(locale, 'سُجّلت دفعة لهذا الحجز بالفعل. حدّث الصفحة للاطّلاع على حالتها.');
    case 'CITY_IN_USE':
      return translate(locale, 'هذه المدينة مرتبطة بحسابات أو عناوين أو حجوزات. يمكنك تعطيلها، لكن لا يمكن حذفها.');
    case 'CITY_MUST_BE_INACTIVE':
      return translate(locale, 'يجب تعطيل المدينة قبل حذفها.');
    case 'LAUNCH_CITY_PROTECTED':
      return translate(locale, 'لا يمكن حذف مدينة الإطلاق.');
    default:
      return fallback;
  }
}
