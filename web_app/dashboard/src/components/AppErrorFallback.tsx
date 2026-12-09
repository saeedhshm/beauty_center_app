import { Box, Button, Typography } from '@mui/material';
import { getActiveLocale, translate } from '../i18n/translations';

export function AppErrorFallback() {
  const t = (message: string) => translate(getActiveLocale(), message);
  return (
    <Box sx={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', px: 2 }}>
      <Box sx={{ textAlign: 'center' }}>
        <Typography variant="h2">{t('حدث خطأ غير متوقع')}</Typography>
        <Typography color="text.secondary" sx={{ my: 2 }}>{t('أعد تحميل الصفحة وتحقّق من الحالة قبل تكرار أي إجراء.')}</Typography>
        <Button variant="contained" onClick={() => window.location.reload()}>{t('إعادة تحميل الصفحة')}</Button>
      </Box>
    </Box>
  );
}
