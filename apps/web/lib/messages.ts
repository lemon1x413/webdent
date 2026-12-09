/** What the user reads when a request fails, by HTTP status. */
const BY_STATUS: Record<number, string> = {
  0: 'Немає зв’язку з сервером. Перевірте інтернет і спробуйте ще раз.',
  400: 'Перевірте введені дані.',
  401: 'Сеанс завершився. Увійдіть знову.',
  403: 'Недостатньо прав для цієї дії.',
  404: 'Не знайдено. Можливо, запис уже видалено.',
  409: 'Дані змінилися. Оновіть сторінку й спробуйте ще раз.',
  413: 'Файл завеликий: до 20 МБ.',
  429: 'Забагато спроб. Зачекайте кілька хвилин і спробуйте знову.',
};

/** API messages worth showing as they are, translated. Others fall back to the status text. */
const BY_MESSAGE: Record<string, string> = {
  'Invalid email or password': 'Неправильна пошта або пароль.',
  'Email is already registered': 'Ця пошта вже зареєстрована.',
  'Working hours follow the 15-minute grid':
    'Час роботи має бути кратним 15 хвилинам: 09:00, 09:15, 09:30…',
  'A day must end after it starts': 'Кінець робочого дня має бути пізніше за початок.',
  'The link is invalid or has expired': 'Посилання недійсне або застаріло. Попросіть новий лист.',
  'The doctor is already busy at this time': 'Цей час щойно зайняли. Оберіть інший вільний час.',
  'The start is not a slot of the doctor working hours': 'Цей час поза графіком лікаря.',
  'The start is in the past': 'Цей час уже минув.',
  'Give the reason for cancelling a visit': 'Вкажіть причину скасування.',
  'Only a scheduled visit that has not started can be moved':
    'Перенести можна лише запланований прийом, який ще не почався.',
  'Only a scheduled visit can be started': 'Почати можна лише запланований прийом.',
  'A completed visit cannot be changed': 'Завершений прийом змінити не можна.',
  'A visit that has started or ended cannot be cancelled':
    'Прийом, який уже почався або завершився, скасувати не можна.',
  'The visit is already paid': 'Цей прийом уже оплачено.',
  'The visit is still in progress': 'Прийом ще не завершено, рахунку поки немає.',
  'The clinic is scheduled for deletion':
    'Клініку заплановано на видалення, вхід закрито. Власник може скасувати видалення за посиланням із листа.',
  'A visit can be started on its day': 'Почати прийом можна в день запису.',
  'The doctor has upcoming appointments; move or cancel them first':
    'У лікаря є майбутні записи. Видалити його можна, коли їх перенесуть до іншого лікаря або скасують.',
  'The doctor has visits in progress; complete them first':
    'У лікаря є розпочаті й не завершені прийоми. Видалити його можна, коли він їх завершить.',
  'Password or clinic name is incorrect': 'Неправильний пароль або назва клініки.',
  'Could not send the confirmation email, try again later':
    'Не вдалося надіслати лист із посиланням для скасування. Клініку не видалено, спробуйте пізніше.',
};

export function errorMessage(status: number, body: unknown): string {
  const message = (body as { message?: unknown } | null)?.message;
  if (typeof message === 'string' && BY_MESSAGE[message]) return BY_MESSAGE[message];
  return BY_STATUS[status] ?? 'Щось пішло не так. Спробуйте пізніше.';
}
