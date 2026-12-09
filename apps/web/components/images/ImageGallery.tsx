'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { formatDate } from '@/lib/format';
import styles from './images.module.css';

export type ImageInfo = { id: string; comment: string | null; createdAt: string };

export function ImageGallery(props: { images: (ImageInfo & { caption?: string })[] }) {
  const t = useTranslations('images');
  const [opened, setOpened] = useState<(typeof props.images)[number] | null>(null);
  return (
    <>
      <div className={styles.grid}>
        {props.images.map((img) => (
          <button
            key={img.id}
            type="button"
            className={styles.thumb}
            onClick={() => setOpened(img)}
          >
            <img src={`/api/images/${img.id}`} alt={img.comment ?? t('alt')} loading="lazy" />
            <span>{img.comment || t('noComment')}</span>
            <small>{img.caption ?? formatDate(img.createdAt)}</small>
          </button>
        ))}
      </div>
      {opened && <Zoom image={opened} onClose={() => setOpened(null)} />}
    </>
  );
}

function Zoom(props: { image: ImageInfo & { caption?: string }; onClose: () => void }) {
  const t = useTranslations('images');
  const tc = useTranslations('common');
  const ref = useRef<HTMLDialogElement>(null);
  const [full, setFull] = useState(false);
  useEffect(() => ref.current?.showModal(), []);
  const { image } = props;
  return (
    <dialog ref={ref} className={styles.zoom} onClose={props.onClose}>
      <div className={`${styles.frame} ${full ? styles.full : ''}`}>
        <img
          src={`/api/images/${image.id}`}
          alt={image.comment ?? t('alt')}
          onClick={() => setFull((f) => !f)}
          title={full ? t('zoomOut') : t('zoomIn')}
        />
      </div>
      <form method="dialog" className={styles.caption}>
        <span>
          {image.comment || t('noComment')} · {image.caption ?? formatDate(image.createdAt)}
        </span>
        <button>{tc('close')}</button>
      </form>
    </dialog>
  );
}
