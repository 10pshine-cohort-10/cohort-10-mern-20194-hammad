import { expect } from 'chai';
import {
  changePasswordBodySchema,
  deleteAccountBodySchema,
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
