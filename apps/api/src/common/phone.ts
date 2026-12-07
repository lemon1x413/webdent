/** 10 to 15 digits, with an optional + and the spaces, brackets and dashes people type. */
export const PHONE_PATTERN = /^(?=(?:\D*\d){10,15}\D*$)\+?[\d ()-]+$/;

/**
 * One number, one form: "050 111 22 33", "+38 (050) 111-22-33" and "380501112233" all become
 * "+380501112233", so the duplicate check (UC-05) sees them as the same patient.
 * Numbers of other countries keep their digits after a +.
 */
export function normalizePhone(phone: string) {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10 && digits.startsWith('0')) return `+38${digits}`;
  return `+${digits}`;
}
