import { expect } from 'chai';
import { Types } from 'mongoose';
import { Label, MAX_LABEL_NAME_LENGTH } from '../../../src/models/label.model';

describe('Label model', () => {
  it('requires an owner and a name of 1 to 50 characters, trimmed', () => {
    const label = new Label({ user: new Types.ObjectId(), name: '  Work ' });
    expect(label.validateSync()).to.equal(undefined);
    expect(label.name).to.equal('Work');

    const errors = new Label({ name: 'x'.repeat(MAX_LABEL_NAME_LENGTH + 1) }).validateSync()
      ?.errors;
    expect(errors).to.have.keys('user', 'name');
    expect(new Label({ user: new Types.ObjectId(), name: '' }).validateSync()?.errors).to.have.key(
      'name',
    );
  });

  it('has a unique, case-insensitive index on owner + name', () => {
    const [fields, options] = Label.schema.indexes()[0] ?? [];
    expect(fields).to.deep.equal({ user: 1, name: 1 });
    expect(options).to.deep.include({ unique: true, collation: { locale: 'en', strength: 2 } });
  });
});
