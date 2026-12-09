'use client';

import { useEffect, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { type ImageInfo, ImageGallery } from './ImageGallery';
import styles from './images.module.css';

type VisitImages = {
  images: ImageInfo[];
  appointment: { startsAt: string; type: { name: string } | null };
};

/** Figma «Doctor Patient Images» (UC-09): every image of the patient, newest first, with its visit. */
export function PatientImages({ patientId }: { patientId: string }) {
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
                caption: `Візит ${formatDate(v.appointment.startsAt)}${v.appointment.type ? `, ${v.appointment.type.name}` : ''}`,
              })),
            )
            .reverse(),
        ),
      (e: ApiError) => setError(e.message),
    );
  }, [patientId]);

  return (
    <section className={`card ${styles.section}`}>
      <h2 className={styles.title}>Знімки</h2>
      {error && <p className="error">{error}</p>}
      {images?.length === 0 && (
        <p className={styles.muted}>Знімків ще немає. Їх додає лікар на сторінці прийому.</p>
      )}
      {!!images?.length && <ImageGallery images={images} />}
    </section>
  );
}
