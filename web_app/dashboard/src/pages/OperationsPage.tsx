import {
  Alert, Box, Button, Chip, Container, Divider, Paper, Stack, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { listLatePayments, listOutbox, retryOutbox } from '../api/operations';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../components/QueryState';
import { describeApiError, formatDateTime, formatMoney } from '../fmt/format';
import { BOOKING_STATUS_LABELS } from '../fmt/format';
import { useI18n } from '../i18n/i18n';

const PAGE_SIZE = 20;
const MAX_PAGE = 1000;
const eventNames: Record<string, string> = {
  booking_requested: 'طلب حجز جديد', booking_accepted: 'قبول حجز',
  booking_rejected: 'رفض حجز', booking_cancelled: 'إلغاء حجز',
  booking_confirmed: 'تأكيد حجز', booking_completed: 'اكتمال حجز',
  booking_expired: 'انتهاء مهلة حجز', payment_refunded: 'ردّ مبلغ',
  payment_failed: 'تعذّر الدفع', review_received: 'تقييم جديد',
};

function queuePage(value: string | null) {
  const page = Number(value);
  return Number.isInteger(page) && page >= 1 && page <= MAX_PAGE ? page : 1;
}

function QueuePagination({ label, page, hasNext, onChange }: {
  label: string; page: number; hasNext: boolean; onChange: (page: number) => void;
}) {
  const { t } = useI18n();
  return (
    <Stack component="nav" aria-label={label} direction="row" spacing={1} sx={{ mt: 2, alignItems: 'center' }}>
      <Button disabled={page <= 1} onClick={() => onChange(page - 1)}>{t('السابق')}</Button>
      <Typography aria-live="polite">{t('صفحة {{page}}', { page })}</Typography>
      <Button disabled={!hasNext || page >= MAX_PAGE} onClick={() => onChange(page + 1)}>{t('التالي')}</Button>
    </Stack>
  );
}

export function OperationsPage() {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [actionError, setActionError] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const outboxPage = queuePage(searchParams.get('outboxPage'));
  const latePage = queuePage(searchParams.get('latePage'));
  const changePage = (key: 'outboxPage' | 'latePage', page: number) => {
    const next = new URLSearchParams(searchParams);
    if (page === 1) next.delete(key);
    else next.set(key, String(page));
    setSearchParams(next);
  };
  const outboxQuery = useQuery({
    queryKey: ['admin-outbox', 'failed', outboxPage],
    queryFn: () => listOutbox({ page: outboxPage, limit: PAGE_SIZE, status: 'failed' }),
  });
  const lateQuery = useQuery({
    queryKey: ['admin-late-payments', latePage],
    queryFn: () => listLatePayments(latePage, PAGE_SIZE),
  });
  const retryMutation = useMutation({
    mutationFn: (id: string) => retryOutbox(id),
    onSuccess: async () => {
      setActionError(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-outbox'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-audit'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-overview'] }),
      ]);
    },
    onError: (cause) => {
      setActionError(cause instanceof ApiError ? describeApiError(cause.code, cause.message) : t('تعذر إعادة المحاولة.'));
      void queryClient.invalidateQueries({ queryKey: ['admin-outbox'] });
    },
  });
  const failedCount = outboxQuery.data?.items.length ?? 0;
  const lateCount = lateQuery.data?.items.length ?? 0;

  return (
    <Container maxWidth="xl" sx={{ py: { xs: 3, md: 4 } }}>
      <PageHeader
         title={t('التشغيل')}
         subtitle={t('راجع الإشعارات التي تعذّر إرسالها والدفعات التي لم يتأكد حجزها.')}
      />
      {outboxQuery.isSuccess && lateQuery.isSuccess && (failedCount > 0 || lateCount > 0) && (
        <Alert severity="warning" sx={{ mb: 3 }}>
           {t('تحتاج النتائج المعروضة إلى مراجعة. إشعارات تعذّر إرسالها: {{failed}}. دفعات متأخرة: {{late}}.', { failed: failedCount, late: lateCount })}
        </Alert>
      )}
      {actionError && <Alert severity="warning" onClose={() => setActionError(null)} sx={{ mb: 2 }}>{actionError}</Alert>}

      <Paper elevation={0} sx={{ p: 3, mb: 3 }}>
         <Typography variant="h6" component="h2" sx={{ mb: 1 }}>{t('إشعارات تعذّر إرسالها')}</Typography>
        <Typography color="text.secondary" sx={{ mb: 2 }}>
           {t('تعيد المحاولة الإشعار إلى قائمة الإرسال. قد يستغرق إرساله بعض الوقت، وتُحفظ المحاولة في سجل التدقيق.')}
        </Typography>
         {outboxQuery.isLoading && <LoadingState label={t('جارٍ تحميل الإشعارات')} />}
        {outboxQuery.error && <ErrorState error={outboxQuery.error} onRetry={() => void outboxQuery.refetch()} />}
        {outboxQuery.data && outboxQuery.data.items.length === 0 && (
          outboxPage === 1
            ? <EmptyState title={t('لا توجد إشعارات تعذّر إرسالها')} hint={t('لا توجد إشعارات تحتاج إلى إعادة المحاولة الآن.')} />
            : <EmptyState title={t('لا توجد نتائج في هذه الصفحة')} />
        )}
        {outboxQuery.data && outboxQuery.data.items.length > 0 && (
          <TableContainer sx={{ overflowX: 'auto' }}>
             <Table aria-label={t('إشعارات تعذّر إرسالها')}>
              <TableHead>
                <TableRow>
                   <TableCell>{t('الحدث')}</TableCell>
                   <TableCell>{t('المحاولات')}</TableCell>
                   <TableCell>{t('آخر خطأ')}</TableCell>
                   <TableCell>{t('الموعد التالي')}</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {outboxQuery.data.items.map((row) => (
                  <TableRow key={row.id} hover>
                    <TableCell>
                      <Typography sx={{ fontWeight: 700 }}>{t(eventNames[row.type] ?? row.type)}</Typography>
                      <Typography variant="caption" color="text.secondary">{formatDateTime(row.createdAt)}</Typography>
                    </TableCell>
                    <TableCell>{row.attempts}</TableCell>
                    <TableCell sx={{ maxWidth: 280 }}>{row.lastError ?? '—'}</TableCell>
                    <TableCell>{formatDateTime(row.nextAttemptAt)}</TableCell>
                    <TableCell align="left">
                      <Button
                        size="small"
                        disabled={retryMutation.isPending}
                        onClick={() => retryMutation.mutate(row.id)}
                      >
                         {t('إعادة المحاولة')}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        <QueuePagination
          label={t('إشعارات تعذّر إرسالها')} page={outboxPage} hasNext={outboxQuery.data?.pagination.hasNext ?? false}
          onChange={(page) => changePage('outboxPage', page)}
        />
      </Paper>

      <Paper elevation={0} sx={{ p: 3 }}>
         <Typography variant="h6" component="h2" sx={{ mb: 1 }}>{t('المدفوعات المتأخرة')}</Typography>
        <Typography color="text.secondary" sx={{ mb: 2 }}>
           {t('سُجّلت هذه الدفعات دون تأكيد الحجوزات المرتبطة بها. راجع تفاصيل الدفعة؛ لا يمكن تأكيد الحجز من هذه الصفحة.')}
        </Typography>
         {lateQuery.isLoading && <LoadingState label={t('جارٍ تحميل المدفوعات المتأخرة')} />}
        {lateQuery.error && <ErrorState error={lateQuery.error} onRetry={() => void lateQuery.refetch()} />}
        {lateQuery.data && lateQuery.data.items.length === 0 && (
          <EmptyState title={latePage === 1 ? t('لا توجد مدفوعات متأخرة') : t('لا توجد نتائج في هذه الصفحة')} />
        )}
        {lateQuery.data && lateQuery.data.items.length > 0 && (
          <TableContainer sx={{ overflowX: 'auto' }}>
             <Table aria-label={t('المدفوعات المتأخرة')}>
              <TableHead>
                <TableRow>
                   <TableCell>{t('المبلغ')}</TableCell>
                   <TableCell>{t('حالة الحجز')}</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {lateQuery.data.items.map((payment) => (
                  <TableRow key={payment.id} hover>
                    <TableCell sx={{ fontWeight: 700 }}>{formatMoney(payment.amount, payment.currency)}</TableCell>
                     <TableCell><Chip size="small" label={BOOKING_STATUS_LABELS[payment.bookingStatus as keyof typeof BOOKING_STATUS_LABELS] ?? payment.bookingStatus} /></TableCell>
                    <TableCell align="left">
                       <Button size="small" component={RouterLink} to={`/payments/${payment.id}`}>{t('مراجعة الدفعة')}</Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        <QueuePagination
          label={t('المدفوعات المتأخرة')} page={latePage} hasNext={lateQuery.data?.pagination.hasNext ?? false}
          onChange={(page) => changePage('latePage', page)}
        />
      </Paper>
      <Box sx={{ mt: 2 }}>
        <Divider sx={{ mb: 2 }} />
        <Typography variant="caption" color="text.secondary">
           {t('إذا توقّف الإرسال قبل تسجيل نتيجته، فقد يصل الإشعار أكثر من مرة.')}
        </Typography>
      </Box>
    </Container>
  );
}
