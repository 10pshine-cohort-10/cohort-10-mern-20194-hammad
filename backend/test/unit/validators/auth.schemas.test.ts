import { expect } from 'chai';
import { loginBodySchema, registerBodySchema } from '../../../src/validators/auth.schemas';

/** The messages of every issue, for readable assertions. */
function issues(result: { success: boolean; error?: { issues: { message: string }[] } }): string[] {
  return result.error?.issues.map((issue) => issue.message) ?? [];
}

describe('auth schemas', () => {
  describe('registerBodySchema', () => {
    const valid = { name: 'Ada Lovelace', email: 'ada@example.com', password: 'notes4ever' };

    it('accepts valid input, trimming the name and normalizing the email', () => {
      const result = registerBodySchema.parse({
        ...valid,
        name: '  Ada  ',
        email: '  Ada@Example.COM ',
      });

      expect(result).to.deep.equal({ ...valid, name: 'Ada', email: 'ada@example.com' });
    });

    it('enforces the name length (2-50)', () => {
      expect(registerBodySchema.safeParse({ ...valid, name: 'A' }).success).to.equal(false);
      expect(registerBodySchema.safeParse({ ...valid, name: 'A'.repeat(51) }).success).to.equal(
        false,
      );
    });

    it('rejects an invalid email', () => {
      expect(issues(registerBodySchema.safeParse({ ...valid, email: 'ada@' }))).to.include(
        'Enter a valid email address',
      );
    });

    it('requires 8+ characters with a letter and a number', () => {
      expect(issues(registerBodySchema.safeParse({ ...valid, password: 'a1' }))).to.include(
        'Password must be at least 8 characters',
      );
      expect(issues(registerBodySchema.safeParse({ ...valid, password: '12345678' }))).to.include(
        'Password must contain a letter',
      );
      expect(issues(registerBodySchema.safeParse({ ...valid, password: 'abcdefgh' }))).to.include(
        'Password must contain a number',
      );
    });

    it('rejects passwords over bcrypt’s 72-byte limit, counting multi-byte characters', () => {
      expect(
        registerBodySchema.safeParse({ ...valid, password: `a1${'x'.repeat(70)}` }).success,
      ).to.equal(true);
      expect(
        issues(registerBodySchema.safeParse({ ...valid, password: `a1${'x'.repeat(71)}` })),
      ).to.include('Password must be at most 72 characters');
      // 'é' is 2 bytes in UTF-8: 36 of them plus "a1" is 74 bytes.
      expect(
        registerBodySchema.safeParse({ ...valid, password: `a1${'é'.repeat(36)}` }).success,
      ).to.equal(false);
    });
  });

  describe('loginBodySchema', () => {
    it('accepts any non-empty password and normalizes the email', () => {
      expect(loginBodySchema.parse({ email: 'ADA@example.com', password: 'x' })).to.deep.equal({
        email: 'ada@example.com',
        password: 'x',
      });
    });

    it('requires both fields', () => {
      const result = loginBodySchema.safeParse({});
      expect(issues(result)).to.include.members(['Email is required', 'Password is required']);
    });
  });
});
