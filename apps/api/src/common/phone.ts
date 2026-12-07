/** Digits with optional +, spaces, brackets and dashes, as people type phone numbers. */
export const PHONE_PATTERN = /^\+?[0-9 ()-]{7,20}$/;

/** "+38 (050) 111-22-33" and "+380501112233" are one number, so the duplicate check sees them as equal. */
export const normalizePhone = (phone: string) => phone.replace(/[ ()-]/g, '');
