'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { type ImageInfo, ImageGallery } from './ImageGallery';
import styles from './images.module.css';

type VisitImages = {
  images: ImageInfo[];
  appointment: { startsAt: string; type: { name: string } | null };
};

export function PatientImages({ patientId }: { patientId: string }) {
  const t = useTranslations('images');
  const [images, setImages] = useState<(ImageInfo & { caption: string })[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api<VisitImages[]>(`/patients/${patientId}/history`).then(
      (visits) =>
        setImages(
          visits
            .flatMap((v) =>
              v.images.map((img) => ({
                ...img,
                caption: `${t('visit', { date: formatDate(v.appointment.startsAt) })}${v.appointment.type ? `, ${v.appointment.type.name}` : ''}`,
              })),
            )
            .reverse(),
        ),
      (e: ApiError) => setError(e.message),
    );
  }, [patientId, t]);

  return (
    <section className={`card ${styles.section}`}>
      <h2 className={styles.title}>{t('title')}</h2>
      {error && <p className="error">{error}</p>}
      {images?.length === 0 && <p className={styles.muted}>{t('empty')}</p>}
      {!!images?.length && <ImageGallery images={images} />}
    </section>
  );
}
