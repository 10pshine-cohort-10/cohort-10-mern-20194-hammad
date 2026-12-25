import { expect } from 'chai';
import {
  changePasswordBodySchema,
  deleteAccountBodySchema,
  updatePreferencesBodySchema,
  updateProfileBodySchema,
} from '../../../src/validators/user.schemas';

describe('user schemas', () => {
  it('update profile: trims the name, checks its length and drops other fields', () => {
    expect(
      updateProfileBodySchema.parse({ name: '  Grace  ', email: 'x@y.zz', tokenVersion: 9 }),
    ).to.deep.equal({ name: 'Grace' });
    expect(updateProfileBodySchema.safeParse({ name: ' A ' }).success).to.equal(false);
    expect(updateProfileBodySchema.safeParse({}).success).to.equal(false);
  });

  it('preferences: takes either one or both, only known values, and never neither', () => {
    const ok = (body: unknown): boolean => updatePreferencesBodySchema.safeParse(body).success;
    expect(updatePreferencesBodySchema.parse({ theme: 'dark', isVerified: true })).to.deep.equal({
      theme: 'dark',
    });
    expect(ok({ viewMode: 'list' })).to.equal(true);
    expect(ok({ theme: 'system', viewMode: 'grid' })).to.equal(true);
    expect(ok({ theme: 'neon' })).to.equal(false);
    expect(ok({ theme: 'dark', viewMode: { $ne: null } })).to.equal(false);
    expect(ok({})).to.equal(false);
  });

  it('change password: applies the new-password rules only to the new one', () => {
    const parse = (currentPassword: string, newPassword: string): string[] =>
      changePasswordBodySchema
        .safeParse({ currentPassword, newPassword })
        .error?.issues.map((issue) => issue.path.join('.')) ?? [];

    expect(parse('x', 'notes4ever')).to.deep.equal([]);
    expect(parse('x', 'short1')).to.deep.equal(['newPassword']);
    expect(parse('', 'notes4ever')).to.deep.equal(['currentPassword']);
    expect(parse('notes4ever', 'notes4ever')).to.deep.equal(['newPassword']);
  });

  it('delete account: needs the password', () => {
    expect(deleteAccountBodySchema.safeParse({}).success).to.equal(false);
    expect(deleteAccountBodySchema.safeParse({ password: { $ne: null } }).success).to.equal(false);
    expect(deleteAccountBodySchema.safeParse({ password: 'x' }).success).to.equal(true);
  });
});
