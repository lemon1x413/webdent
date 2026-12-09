'use client';

import { Upload } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import styles from './images.module.css';

const MAX_BYTES = 20 * 1024 * 1024;

export function ImageUpload(props: { visitId: string; onUploaded: () => void }) {
  const t = useTranslations('images');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get('file') as File;
    // The API checks again by the file's bytes; this only saves sending 20 MB for nothing.
    if (file.size > MAX_BYTES) return setError(t('tooBig'));
    setBusy(true);
    setError('');
    try {
      await api(`/visits/${props.visitId}/images`, { form: data });
      form.reset();
      props.onUploaded();
    } catch (e) {
      setError((e as ApiError).message);
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit}>
      <div className={styles.upload}>
        <label>
          {t('file')}
          <input name="file" type="file" accept="image/jpeg,image/png" required />
        </label>
        <label>
          {t('comment')}
          <input name="comment" maxLength={1000} placeholder={t('commentPlaceholder')} />
        </label>
        <button disabled={busy}>
          <Upload size={18} aria-hidden />
          {t('upload')}
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
