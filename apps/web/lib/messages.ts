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
};

export function errorMessage(status: number, body: unknown): string {
  const message = (body as { message?: unknown } | null)?.message;
  if (typeof message === 'string' && BY_MESSAGE[message]) return BY_MESSAGE[message];
  return BY_STATUS[status] ?? 'Щось пішло не так. Спробуйте пізніше.';
}
