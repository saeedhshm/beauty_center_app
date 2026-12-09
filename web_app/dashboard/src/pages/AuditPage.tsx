import {
  Box, Button, Container, FormControl, InputLabel, MenuItem, Paper, Select,
  Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import { auditResourcePath, listAuditLogs } from '../api/audit';
import type { AuditLog } from '../api/types';
import { AuditDetails } from '../components/AuditDetails';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../components/QueryState';
import { formatDateTime } from '../fmt/format';
import { useI18n } from '../i18n/i18n';

const PAGE_SIZE = 20;
const recordNames: Record<string, string> = {
  user: 'الحساب', expert: 'الخبيرة', booking: 'الحجز', payment: 'الدفعة',
  payout: 'التحويل', service: 'الخدمة', settings: 'الإعدادات', city: 'المدينة',
  notification_outbox: 'الإشعار',
};

function resourceLabel({ resourceType: type, resourceId: id, cityName }: AuditLog, t: ReturnType<typeof useI18n>['t']) {
  if (type === 'settings' && id === 'booking_policy') return t('إعدادات سياسة الحجز');
  if (type === 'settings' && id === 'market') return t('إعدادات عملة السوق');
  if (type === 'city') return cityName || t('اسم المدينة غير متاح');
  return Object.hasOwn(recordNames, type) ? t(recordNames[type]!) : t('سجل آخر');
}
const actionNames: Record<string, string> = {
  'booking.cancelled': 'إلغاء حجز', 'payment.refunded': 'ردّ مبلغ',
  'payout.created': 'إنشاء تحويل', 'payout.transferred': 'تسجيل تنفيذ تحويل',
  'city.created': 'إضافة مدينة', 'city.updated': 'تعديل مدينة', 'city.deleted': 'حذف مدينة',
  'city.boundary_updated': 'تعديل حدود مدينة', 'expert.approval_updated': 'تعديل حالة اعتماد خبيرة',
  'outbox.retried': 'إعادة محاولة إرسال إشعار', 'service.created': 'إضافة خدمة',
  'service.updated': 'تعديل خدمة', 'settings.updated': 'تعديل الإعدادات',
  'user.deactivated': 'تعطيل حساب', 'user.reactivated': 'إعادة تفعيل حساب',
  'market.currency_updated': 'تغيير عملة السوق',
};

export function AuditPage() {
  const { t } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number(searchParams.get('page') ?? 1) || 1);
  const action = searchParams.get('action') ?? '';
  const resourceType = searchParams.get('resourceType') ?? '';
  const actorId = searchParams.get('actorId') ?? '';
  const query = useQuery({
    queryKey: ['admin-audit', page, action, resourceType, actorId],
    queryFn: () => listAuditLogs({
      page,
      limit: PAGE_SIZE,
      ...(action === '' ? {} : { action }),
      ...(resourceType === '' ? {} : { resourceType }),
      ...(actorId === '' ? {} : { actorId }),
    }),
  });
  const update = (next: { page?: number; action?: string; resourceType?: string; actorId?: string }) => {
    const params = new URLSearchParams();
    const nextPage = next.page ?? page;
    if (nextPage > 1) params.set('page', String(nextPage));
    const nextAction = next.action ?? action;
    if (nextAction !== '') params.set('action', nextAction);
    const nextType = next.resourceType ?? resourceType;
    if (nextType !== '') params.set('resourceType', nextType);
    const nextActor = next.actorId ?? actorId;
    if (nextActor !== '') params.set('actorId', nextActor);
    setSearchParams(params);
  };

  return (
    <Container maxWidth="xl" sx={{ py: { xs: 3, md: 4 } }}>
      <PageHeader title={t('سجل التدقيق')} subtitle={t('يعرض السجل كل إجراء إداري، ومن نفّذه، ووقت تنفيذه.')} />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2 }}>
        <FormControl sx={{ minWidth: 180 }}>
          <InputLabel id="action-filter-label">{t('الإجراء')}</InputLabel>
          <Select labelId="action-filter-label" label={t('الإجراء')} value={action}
            onChange={(event) => update({ action: event.target.value, page: 1 })}>
            <MenuItem value="">{t('الكل')}</MenuItem>
            {Object.entries(actionNames).map(([code, label]) => <MenuItem key={code} value={code}>{t(label)}</MenuItem>)}
            {action && !Object.hasOwn(actionNames, action) && <MenuItem value={action}>{t('إجراء إداري آخر')}</MenuItem>}
          </Select>
        </FormControl>
        <FormControl sx={{ minWidth: 180 }}>
          <InputLabel id="resource-filter-label">{t('نوع السجل')}</InputLabel>
          <Select labelId="resource-filter-label" label={t('نوع السجل')} value={resourceType}
            onChange={(event) => update({ resourceType: event.target.value, page: 1 })}>
            <MenuItem value="">{t('الكل')}</MenuItem>
            {['user', 'expert', 'booking', 'payment', 'payout', 'service', 'settings', 'city'].map((type) => (
              <MenuItem key={type} value={type}>{t(recordNames[type] ?? type)}</MenuItem>
            ))}
          </Select>
        </FormControl>
        <TextField label={t('معرّف منفّذ الإجراء')} defaultValue={actorId} sx={{ minWidth: 220 }}
          slotProps={{ htmlInput: { dir: 'ltr' } }}
          onBlur={(event) => update({ actorId: event.target.value.trim(), page: 1 })}
          onKeyDown={(event) => { if (event.key === 'Enter') update({ actorId: (event.target as HTMLInputElement).value.trim(), page: 1 }); }} />
      </Stack>
      {query.isLoading && <LoadingState label={t('جارٍ تحميل السجل')} />}
      {query.error && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.data && query.data.items.length === 0 && (
        <EmptyState title={t('لا توجد إجراءات تطابق البحث')} hint={t('غيّر خيارات البحث أو اعرض جميع الإجراءات.')} />
      )}
      {query.data && query.data.items.length > 0 && (
        <Paper elevation={0}>
          <TableContainer sx={{ overflowX: 'auto' }}>
            <Table aria-label={t('سجل التدقيق')}>
              <TableHead>
                <TableRow>
                  <TableCell>{t('الوقت')}</TableCell>
                  <TableCell>{t('الإجراء')}</TableCell>
                  <TableCell>{t('السجل المرتبط')}</TableCell>
                  <TableCell>{t('التفاصيل')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {query.data.items.map((row) => {
                  const path = auditResourcePath(row.resourceType, row.resourceId);
                  return (
                    <TableRow key={row.id} hover>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDateTime(row.createdAt)}</TableCell>
                      <TableCell>
                         <Typography sx={{ fontWeight: 700 }}>{Object.hasOwn(actionNames, row.action) ? t(actionNames[row.action]!) : t('إجراء إداري آخر')}</Typography>
                         <Typography variant="caption" color="text.secondary">
                           {row.actorName ? t('بواسطة: {{name}}', { name: row.actorName }) : t('اسم منفّذ الإجراء غير متاح')}
                         </Typography>
                      </TableCell>
                      <TableCell>
                         <Typography variant="body2">{resourceLabel(row, t)}</Typography>
                         {path && (
                           <Button size="small" component={RouterLink} to={path}>
                             {row.resourceType === 'settings' ? t('عرض الإعدادات') : t('عرض السجل')}
                           </Button>
                        )}
                      </TableCell>
                      <TableCell sx={{ minWidth: 220 }}><AuditDetails details={row.details} action={row.action} /></TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
          <Stack direction="row" spacing={1} sx={{ p: 2, justifyContent: 'flex-start' }}>
            <Button disabled={page <= 1} onClick={() => update({ page: page - 1 })}>{t('السابق')}</Button>
            <Typography sx={{ alignSelf: 'center' }} aria-live="polite">{t('صفحة {{page}}', { page })}</Typography>
            <Button disabled={!query.data.pagination.hasNext} onClick={() => update({ page: page + 1 })}>{t('التالي')}</Button>
          </Stack>
        </Paper>
      )}
      <Box sx={{ mt: 2 }}>
        <Typography variant="caption" color="text.secondary">
          {t('يشمل السجل عمليات ردّ المبالغ وإلغاء الحجوزات وتسجيل التحويلات وتعطيل الحسابات.')}
        </Typography>
      </Box>
    </Container>
  );
}
