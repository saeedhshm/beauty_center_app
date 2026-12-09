import { Alert, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, TextField } from '@mui/material';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { ApiError } from '../api/client';
import { replaceCityBoundary, type AdminCity } from '../api/settings';
import { useI18n } from '../i18n/i18n';

export function CityBoundaryDialog({ city, onClose, onSaved }: {
  city: AdminCity; onClose: () => void; onSaved: () => Promise<void>;
}) {
  const { t } = useI18n();
  const [input, setInput] = useState('');
  const [syntaxError, setSyntaxError] = useState(false);
  const save = useMutation({
    mutationFn: (boundary: unknown) => replaceCityBoundary(city.id, boundary),
    onSuccess: async () => { await onSaved(); onClose(); },
  });
  const submit = () => {
    try {
      const boundary: unknown = JSON.parse(input);
      setSyntaxError(false);
      save.mutate(boundary);
    } catch { setSyntaxError(true); }
  };
  const fields = save.error instanceof ApiError ? Object.values(save.error.fields ?? {}).flat() : [];
  return <Dialog open fullWidth maxWidth="md" aria-labelledby="boundary-title" onClose={() => { if (!save.isPending) onClose(); }}>
    <DialogTitle id="boundary-title">{t('استبدال حدود المدينة')}: {city.name}</DialogTitle>
    <DialogContent>
      <DialogContentText>{t('أدخل بيانات الحدود في كائن JSON واحد: الشكل (geometry) بصيغة GeoJSON، والإحداثيات (south وwest وnorth وeast) كنصوص داخل bounds، ومرجع OpenStreetMap في sourceRef. يستبدل الحفظ الحدود الحالية وتظل المدينة معطّلة.')}</DialogContentText>
      <TextField fullWidth multiline minRows={6} margin="normal" label={t('بيانات الحدود')} value={input}
        disabled={save.isPending} slotProps={{ htmlInput: { dir: 'ltr' } }}
        error={syntaxError} helperText={syntaxError ? t('أدخل بيانات صحيحة بصيغة JSON.') : undefined}
        onChange={(event) => { setInput(event.target.value); setSyntaxError(false); save.reset(); }} />
      {save.error && <Alert severity="error">{fields.join(' · ') || save.error.message}</Alert>}
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose} disabled={save.isPending}>{t('إلغاء')}</Button>
      <Button onClick={submit} disabled={!input.trim() || save.isPending}>{t('حفظ الحدود')}</Button>
    </DialogActions>
  </Dialog>;
}
