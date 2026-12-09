import { Stack, Typography } from '@mui/material';
import { APPROVAL_STATUS_LABELS, BOOKING_STATUS_LABELS, formatCommissionRate } from '../fmt/format';
import { useI18n } from '../i18n/i18n';

const labels: Record<string, string> = {
  isActive: 'التفعيل', id: 'المعرّف', name: 'الاسم', code: 'الرمز', description: 'الوصف',
  durationMin: 'المدة بالدقائق', acceptanceTimeoutMinutes: 'مهلة القبول (دقيقة)',
  paymentTimeoutMinutes: 'مهلة الدفع (دقيقة)', commissionRate: 'العمولة', currency: 'العملة',
  amount: 'المبلغ', bookingId: 'معرّف الحجز', bookingIds: 'معرّفات الحجوزات', expertId: 'معرف الخبيرة',
  transferRef: 'مرجع التحويل', role: 'الدور', from: 'حالة الحجز السابقة', bookingStatus: 'حالة الحجز',
  reason: 'السبب', approvalStatus: 'حالة الاعتماد', source: 'مصدر الحدود', sourceRef: 'مرجع الحدود',
  status: 'حالة الحدود', north: 'الحد الشمالي', south: 'الحد الجنوبي', east: 'الحد الشرقي', west: 'الحد الغربي',
};

type Translator = ReturnType<typeof useI18n>['t'];

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
}

function fields(value: unknown, action: string) {
  if (action === 'expert.approval_updated' && typeof value === 'string') return { approvalStatus: value };
  const data = record(value);
  const location = record(data.location);
  return { ...data, ...location, ...record(data.bounds ?? location.bounds) };
}

function displayValue(key: string, value: unknown, t: Translator): string | undefined {
  if (value === null || value === '') return t('غير محدد');
  if (key === 'isActive' && typeof value === 'boolean') return value ? t('مفعّل') : t('معطّل');
  if (key === 'bookingIds' && Array.isArray(value) && value.every(id => typeof id === 'string')) {
    return value.join(t('، ')) || '—';
  }
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const text = String(value);
  if (key === 'commissionRate') return formatCommissionRate(text);
  if (key === 'approvalStatus' && Object.hasOwn(APPROVAL_STATUS_LABELS, text)) {
    return APPROVAL_STATUS_LABELS[text as keyof typeof APPROVAL_STATUS_LABELS];
  }
  if ((key === 'bookingStatus' || key === 'from') && Object.hasOwn(BOOKING_STATUS_LABELS, text)) {
    return BOOKING_STATUS_LABELS[text as keyof typeof BOOKING_STATUS_LABELS];
  }
  if (key === 'role') {
    if (text === 'customer') return t('عميلة');
    if (text === 'expert') return t('خبيرة');
    if (text === 'admin') return t('مدير');
  }
  if (key === 'status' && text === 'ready') return t('جاهزة');
  if (key === 'status' && text === 'not_configured') return t('غير مضبوطة');
  return text;
}

export function AuditDetails({ action, details }: { action: string; details: unknown }) {
  const { t } = useI18n();
  const data = record(details);
  const before: Record<string, unknown> = fields(data.before, action);
  const after: Record<string, unknown> = fields(data.after, action);
  const extra: Record<string, unknown> = fields(data, action);
  const lines = Object.entries(labels).flatMap(([key, label]) => {
    const previous = displayValue(key, before[key], t);
    const next = displayValue(key, after[key], t);
    let text = displayValue(key, extra[key], t);
    if (previous !== undefined && next !== undefined) {
      if (before[key] === after[key]) return [];
      text = t('من «{{before}}» إلى «{{after}}»', { before: previous, after: next });
    } else if (previous !== undefined) {
      text = t('قبل الإجراء: {{value}}', { value: previous });
    } else if (next !== undefined) {
      text = t('بعد الإجراء: {{value}}', { value: next });
    }
    return text === undefined ? [] : [
      <Typography key={key} variant="body2"><strong>{t(label)}: </strong><bdi>{text}</bdi></Typography>,
    ];
  });
  return lines.length
    ? <Stack spacing={0.5} sx={{ overflowWrap: 'anywhere' }}>{lines}</Stack>
    : <Typography variant="body2" color="text.secondary">{t('لا توجد تفاصيل إضافية للعرض.')}</Typography>;
}
