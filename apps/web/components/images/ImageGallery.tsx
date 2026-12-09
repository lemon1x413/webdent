'use client';

import { useEffect, useRef, useState } from 'react';
import { formatDate } from '@/lib/format';
import styles from './images.module.css';

/** One image as the visit and history endpoints list it. */
export type ImageInfo = { id: string; comment: string | null; createdAt: string };

/** Figma «Doctor Patient Images»: thumbnails; a click opens the image large, a second click zooms to full size. */
export function ImageGallery(props: { images: (ImageInfo & { caption?: string })[] }) {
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
            <img src={`/api/images/${img.id}`} alt={img.comment ?? 'Знімок'} loading="lazy" />
            <span>{img.comment || 'Без коментаря'}</span>
            <small>{img.caption ?? formatDate(img.createdAt)}</small>
          </button>
        ))}
      </div>
      {opened && <Zoom image={opened} onClose={() => setOpened(null)} />}
    </>
  );
}

function Zoom(props: { image: ImageInfo & { caption?: string }; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [full, setFull] = useState(false);
  useEffect(() => ref.current?.showModal(), []);
  const { image } = props;
  return (
    <dialog ref={ref} className={styles.zoom} onClose={props.onClose}>
      <div className={`${styles.frame} ${full ? styles.full : ''}`}>
        <img
          src={`/api/images/${image.id}`}
          alt={image.comment ?? 'Знімок'}
          onClick={() => setFull((f) => !f)}
          title={full ? 'Зменшити' : 'Збільшити до реального розміру'}
        />
      </div>
      <form method="dialog" className={styles.caption}>
        <span>
          {image.comment || 'Без коментаря'} · {image.caption ?? formatDate(image.createdAt)}
        </span>
        <button>Закрити</button>
      </form>
    </dialog>
  );
}
