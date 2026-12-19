import {
  Alert, Box, Button, Chip, Container, Dialog, DialogActions, DialogContent, DialogContentText,
  DialogTitle, Divider, Paper, Stack, TextField, Typography,
} from '@mui/material';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link as RouterLink, useParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { getPayment, refundPayment } from '../api/payments';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../components/QueryState';
import {
  BOOKING_STATUS_LABELS, bookingStatusTone, describeApiError, formatBookingTime, formatDateTime, formatMoney,
  PAYMENT_STATUS_LABELS, paymentStatusTone,
} from '../fmt/format';
import { useI18n } from '../i18n/i18n';

export function PaymentDetailPage() {
  const { t } = useI18n();
  const { id = '' } = useParams();
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ['admin-payment', id],
    queryFn: () => getPayment(id),
    enabled: id.length > 0,
  });
  const mutation = useMutation({
    mutationFn: () => refundPayment(id, reason.trim() === '' ? undefined : reason.trim()),
    onSuccess: async () => {
      setConfirmOpen(false);
      setReason('');
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['admin-payment', id] });
      await queryClient.invalidateQueries({ queryKey: ['admin-payments'] });
    },
    onError: (cause) => {
      if (cause instanceof ApiError && (cause.code === 'INVALID_TRANSITION' || cause.code === 'BOOKING_IN_PAYOUT')) {
        setActionError(describeApiError(cause.code, cause.message));
        void queryClient.invalidateQueries({ queryKey: ['admin-payment', id] });
      } else {
      setActionError(cause instanceof ApiError ? describeApiError(cause.code, cause.message) : t('تعذّر التحقق من ردّ المبلغ. راجع حالة الدفعة قبل إعادة المحاولة.'));
      }
    },
  });
  const detail = query.data;
  const payment = detail;
  const canRefund = payment !== undefined && payment.status === 'paid';

  return (
    <Container maxWidth="xl" sx={{ py: { xs: 3, md: 4 } }}>
      <PageHeader
        title={t('تفاصيل الدفعة')}
        actions={<Button component={RouterLink} to="/payments">{t('عودة إلى القائمة')}</Button>}
      />
      {query.isLoading && <LoadingState label={t('جارٍ تحميل الدفعة')} />}
      {query.error && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {payment && (
        <Stack spacing={3}>
          {actionError && <Alert severity="warning" onClose={() => setActionError(null)}>{actionError}</Alert>}
          <Paper elevation={0} sx={{ p: 3 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}>
              <Box>
                <Typography variant="h5" component="h2">{formatMoney(payment.amount, payment.currency)}</Typography>
                 <Typography color="text.secondary">{t('المزود')}: {payment.provider === 'demo' ? t('بوابة الدفع التجريبية') : payment.provider} · {t('المرجع')}: <bdi>{payment.providerRef ?? '—'}</bdi></Typography>
                 {payment.failureReason && <Typography color="error">{t('سبب الفشل')}: {payment.failureReason}</Typography>}
                {payment.status === 'refunded' && (
                   <Typography>{t('رُدّ المبلغ بالكامل')}: {formatMoney(payment.refundedAmount, payment.currency)} {t('في')} {formatDateTime(payment.refundedAt)}</Typography>
                )}
              </Box>
              <Chip color={paymentStatusTone(payment.status)} label={PAYMENT_STATUS_LABELS[payment.status]} />
            </Stack>
            <Divider sx={{ my: 2.5 }} />
               <Stack spacing={1}>
                 <Typography component="div">
                 {t('الحجز')}: <Button size="small" component={RouterLink} to={`/bookings/${payment.bookingId}`}>{t('فتح التفاصيل')}</Button>
              </Typography>
              {detail.booking && (
                <>
                   <Typography component="div">
                     {t('حالة الحجز')}:{' '}
                    <Chip
                      size="small"
                      color={bookingStatusTone(detail.booking.status as keyof typeof BOOKING_STATUS_LABELS)}
                      label={BOOKING_STATUS_LABELS[detail.booking.status as keyof typeof BOOKING_STATUS_LABELS] ?? detail.booking.status}
                    />
                  </Typography>
                  <Typography>
                    {t('الفترة')}: {formatBookingTime(detail.booking.startsAt, detail.booking.timeZone, detail.booking.endsAt)}
                  </Typography>
                   <Typography>{t('إجمالي الحجز')}: {formatMoney(detail.booking.totalAmount, detail.booking.currency)}</Typography>
                </>
              )}
            </Stack>
          </Paper>

          <Paper elevation={0} sx={{ p: 3 }}>
             <Typography variant="h6" component="h2" sx={{ mb: 1 }}>{t('ردّ المبلغ')}</Typography>
            <Typography color="text.secondary" sx={{ mb: 2 }}>
               {t('يمكن ردّ المبلغ كاملًا فقط، وقبل إكمال الحجز أو صرف مستحقاته. لا يتاح ردّ جزء من المبلغ.')}
            </Typography>
            <Button variant="outlined" color="error" disabled={!canRefund || mutation.isPending} onClick={() => setConfirmOpen(true)}>
               {t('ردّ المبلغ كاملًا')}
            </Button>
            {!canRefund && (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                 {t('لا يمكن ردّ المبلغ إلا إذا كانت الدفعة مدفوعة.')}
              </Typography>
            )}
          </Paper>
        </Stack>
      )}
       {!query.isLoading && !query.error && !detail && <EmptyState title={t('الدفعة غير موجودة')} />}
      <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)} aria-labelledby="payment-refund-title">
         <DialogTitle id="payment-refund-title">{t('تأكيد ردّ المبلغ كاملًا')}</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
             {t('قد يؤدي ردّ المبلغ إلى إلغاء الحجز المؤكد المرتبط به. بعد التأكيد، تحقّق من حالة الدفعة والحجز.')}
          </DialogContentText>
          <TextField
             label={t('سبب ردّ المبلغ (اختياري)')}
            fullWidth
            multiline
            rows={2}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            slotProps={{ htmlInput: { maxLength: 500 } }}
          />
        </DialogContent>
        <DialogActions>
           <Button onClick={() => setConfirmOpen(false)}>{t('تراجع')}</Button>
           <Button variant="contained" color="error" disabled={mutation.isPending} onClick={() => mutation.mutate()}>{t('تأكيد ردّ المبلغ')}</Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
