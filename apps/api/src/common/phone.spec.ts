import { normalizePhone, PHONE_PATTERN } from './phone';

describe('phone numbers', () => {
  it.each(['050 111 22 33', '0501112233', '+38 (050) 111-22-33', '380501112233', '+380501112233'])(
    'brings %s to +380501112233',
    (input) => {
      expect(PHONE_PATTERN.test(input)).toBe(true);
      expect(normalizePhone(input)).toBe('+380501112233');
    },
  );

  it('keeps foreign numbers as they are, with a +', () => {
    expect(normalizePhone('+48 512 345 678')).toBe('+48512345678');
  });

  it.each(['(((((((', '-------', '050 111', '+1 234 567 890 123 456', '050-111-22-33 x'])(
    'rejects %s',
    (input) => expect(PHONE_PATTERN.test(input)).toBe(false),
  );
});
