import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import { Box, Chip, Container, Paper, Stack, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import { useI18n } from '../i18n/i18n';

function cairoDate(locale: string) {
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Cairo',
  }).format(new Date());
}

export function HomePage() {
  const auth = useAuth();
  const { locale, t } = useI18n();
  const liveModules = [
    { number: '01', title: t('الملخص'), text: t('اطّلع على عدد الحجوزات والمدفوعات خلال الفترة التي تختارها.'), to: '/overview' },
    { number: '02', title: t('الخدمات'), text: t('أضف خدمة أو عدّل اسمها ومدتها وتوافرها.'), to: '/services' },
    { number: '03', title: t('الحجوزات'), text: t('اعرض موعد الحجز ومبلغه وتتبّع تغيّر حالته.'), to: '/bookings' },
    { number: '04', title: t('المدفوعات'), text: t('راجع محاولات الدفع والمبالغ المستردة.'), to: '/payments' },
    { number: '05', title: t('الحسابات'), text: t('ابحث عن حساب بالاسم أو رقم الهاتف وراجع بياناته.'), to: '/users' },
    { number: '06', title: t('الإعدادات'), text: t('اضبط مهل الحجز والعمولة، وأدر المدن وعملة السوق.'), to: '/settings' },
  ];
  return (
    <Container maxWidth="xl" sx={{ py: { xs: 3, md: 5 }, px: { xs: 2, md: 4 } }}>
      <Paper className="welcome-panel" elevation={0}>
        <Box sx={{ position: 'relative', zIndex: 1, maxWidth: 680 }}>
          <Stack direction="row" spacing={1} sx={{ mb: 3, alignItems: 'center' }}>
            <Chip label={t('نسخة تجريبية')} className="demo-chip" />
          </Stack>
          <Typography variant="body2" sx={{ color: 'rgba(255,250,246,.65)', mb: 1 }}>{cairoDate(locale)}</Typography>
          <Typography variant="h1" sx={{ color: '#fffaf6', fontSize: { xs: '2.25rem', md: '3.7rem' }, lineHeight: 1.1 }}>
            {auth.user?.name ? t('مرحبًا، {{name}}', { name: auth.user.name }) : t('مرحبًا بعودتك')}
          </Typography>
          <Typography sx={{ color: 'rgba(255,250,246,.72)', mt: 2, maxWidth: 570, lineHeight: 1.9 }}>
            {t('من هنا يمكنك متابعة الحجوزات، ومراجعة المدفوعات، وإدارة خدمات لمسة.')}
          </Typography>
        </Box>
      </Paper>

      <Paper className="roadmap-card" elevation={0} sx={{ mt: 3 }}>
        <Typography variant="h2" sx={{ mb: 3, fontSize: '1.65rem' }}>{t('أقسام لوحة التحكم')}</Typography>
        <Stack divider={<Box className="roadmap-divider" />}>
          {liveModules.map((module) => (
            <Box key={module.number} className="roadmap-item" component={RouterLink} to={module.to} sx={{ textDecoration: 'none', color: 'inherit' }}>
              <Typography className="roadmap-number">{module.number}</Typography>
              <Box sx={{ flexGrow: 1 }}>
                <Typography sx={{ fontWeight: 800 }}>{module.title}</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: .5 }}>{module.text}</Typography>
              </Box>
              <ArrowBackRounded color="action" />
            </Box>
          ))}
        </Stack>
      </Paper>
    </Container>
  );
}
