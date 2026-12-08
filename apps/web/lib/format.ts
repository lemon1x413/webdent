/** The clinic works in Kyiv time, whatever the time zone of the browser (as clinicTime in the API). */
const ZONE = 'Europe/Kyiv';

const date = new Intl.DateTimeFormat('uk-UA', {
  timeZone: ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});
const time = new Intl.DateTimeFormat('uk-UA', {
  timeZone: ZONE,
  hour: '2-digit',
  minute: '2-digit',
});
const money = new Intl.NumberFormat('uk-UA', { style: 'currency', currency: 'UAH' });

export const formatDate = (iso: string) => date.format(new Date(iso));
export const formatTime = (iso: string) => time.format(new Date(iso));
/** The API sends money as a decimal string ("1800.5") and does all sums; Number is only for display. */
export const formatMoney = (amount: string) => money.format(Number(amount));
