import { join } from 'node:path';

// Images live in one folder per clinic, so deleting a clinic removes its folder in one go.
const UPLOADS_DIR = process.env.UPLOADS_DIR ?? 'uploads';

export const clinicUploadsDir = (clinicId: string) => join(UPLOADS_DIR, clinicId);

/** File names are image ids only: nothing from the user ever reaches the path. */
export const imagePath = (clinicId: string, imageId: string) =>
  join(clinicUploadsDir(clinicId), imageId);
