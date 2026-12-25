import {
  hasErrors,
  serverFieldErrors,
  validateEmail,
  validateLogin,
  validateName,
  validateNewPassword,
  validateSignup,
} from './validation';

describe('validation', () => {
  describe('validateEmail', () => {
    it.each([
      ['', 'Email is required'],
      ['   ', 'Email is required'],
      ['not-an-email', 'Enter a valid email address'],
      ['a@b', 'Enter a valid email address'],
      ['a@b..io', 'Enter a valid email address'],
      ['a@b.io.', 'Enter a valid email address'],
      [`${'a'.repeat(250)}@b.io`, 'Email is too long'],
    ])('rejects %j', (email, message) => {
      expect(validateEmail(email)).toBe(message);
    });

    it('accepts a normal address, ignoring surrounding spaces', () => {
      expect(validateEmail('  ada@example.com ')).toBeUndefined();
      expect(validateEmail('ada.l@mail.example.co.uk')).toBeUndefined();
    });
  });

  describe('validateNewPassword', () => {
    it.each([
      ['', 'Password is required'],
      ['abc123', 'Password must be at least 8 characters'],
      ['abcdefgh', 'Password must contain a number'],
      ['12345678', 'Password must contain a letter'],
      [`a1${'é'.repeat(36)}`, 'Password must be at most 72 characters'],
    ])('rejects %j', (password, message) => {
      expect(validateNewPassword(password)).toBe(message);
    });

    it('accepts a letter-and-number password of 8+ characters', () => {
      expect(validateNewPassword('Demo1234')).toBeUndefined();
    });
  });

  describe('validateName', () => {
    it.each([
      ['', 'Name is required'],
      ['A', 'Name must be at least 2 characters'],
      ['a'.repeat(51), 'Name must be at most 50 characters'],
    ])('rejects %j', (name, message) => {
      expect(validateName(name)).toBe(message);
    });

    it('accepts a normal name', () => {
      expect(validateName(' Ada ')).toBeUndefined();
    });
  });

  it('validateLogin only checks that a password is present', () => {
    expect(validateLogin({ email: 'ada@example.com', password: 'x' })).toEqual({});
    expect(validateLogin({ email: '', password: '' })).toEqual({
      email: 'Email is required',
      password: 'Password is required',
    });
  });

  it('validateSignup reports every invalid field', () => {
    expect(validateSignup({ name: 'Ada', email: 'ada@example.com', password: 'Demo1234' })).toEqual(
      {},
    );
    expect(Object.keys(validateSignup({ name: '', email: '', password: '' }))).toEqual([
      'name',
      'email',
      'password',
    ]);
  });

  it('hasErrors ignores undefined entries', () => {
    expect(hasErrors({})).toBe(false);
    expect(hasErrors({ email: undefined })).toBe(false);
    expect(hasErrors({ email: 'Bad' })).toBe(true);
  });

  it('serverFieldErrors keeps the first message for each known field', () => {
    const errors = serverFieldErrors(
      [
        { field: 'email', message: 'Taken' },
        { field: 'email', message: 'Second' },
        { field: 'unknown', message: 'Ignored' },
        { message: 'No field' },
      ],
      ['email', 'password'] as const,
    );
    expect(errors).toEqual({ email: 'Taken' });
  });
});
