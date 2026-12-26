import { expect } from 'chai';
import { User } from '../../../src/models/user.model';

describe('User model', () => {
  const data = { name: 'Ada', email: '  Ada@Example.COM ', passwordHash: 'bcrypt-hash' };

  it('applies defaults and normalizes the email', () => {
    const user = new User(data);

    expect(user.email).to.equal('ada@example.com');
    expect(user.preferences.theme).to.equal('system');
    expect(user.preferences.viewMode).to.equal('grid');
    expect(user.isVerified).to.equal(false);
    expect(user.tokenVersion).to.equal(0);
  });

  it('serializes with id and without passwordHash, tokenVersion, _id or __v', () => {
    // toJSON's declared type is the raw document; the transform reshapes it at runtime.
    const json = new User(data).toJSON() as unknown as Record<string, unknown>;

    expect(json.id).to.be.a('string');
    expect(json).to.not.have.any.keys('passwordHash', 'tokenVersion', '_id', '__v');
  });

  it('rejects a name outside 2-50 characters and an unknown theme', async () => {
    const user = new User({ ...data, name: 'A', preferences: { theme: 'neon' } });

    const err = await user.validate().catch((error: unknown) => error);
    expect(err).to.have.nested.property('errors.name');
    expect(err).to.have.nested.property('errors.preferences\\.theme');
  });
});
