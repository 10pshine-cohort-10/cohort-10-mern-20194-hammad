import { expect } from 'chai';
import { MAX_LABEL_NAME_LENGTH, MAX_LABELS_PER_USER } from '../../../src/models/label.model';
import { labelBodySchema, setNoteLabelsBodySchema } from '../../../src/validators/label.schemas';
import { newId } from '../../helpers/factories';

describe('label schemas', () => {
  it('a name is trimmed, 1 to 50 characters', () => {
    expect(labelBodySchema.parse({ name: '  Work  ' })).to.deep.equal({ name: 'Work' });
    expect(labelBodySchema.parse({ name: 'x'.repeat(MAX_LABEL_NAME_LENGTH) }).name).to.have.length(
      MAX_LABEL_NAME_LENGTH,
    );
    for (const name of ['', '  ', 'x'.repeat(MAX_LABEL_NAME_LENGTH + 1), 7, undefined]) {
      expect(labelBodySchema.safeParse({ name }).success, String(name)).to.equal(false);
    }
  });

  it('labelIds are ids, a repeated one counts once, at most the per-user limit', () => {
    const [a, b] = [newId(), newId()];
    expect(setNoteLabelsBodySchema.parse({ labelIds: [a, b, a] })).to.deep.equal({
      labelIds: [a, b],
    });
    expect(setNoteLabelsBodySchema.parse({ labelIds: [] })).to.deep.equal({ labelIds: [] });
    expect(setNoteLabelsBodySchema.safeParse({ labelIds: ['nope'] }).success).to.equal(false);
    expect(setNoteLabelsBodySchema.safeParse({}).success).to.equal(false);
    const tooMany = Array.from({ length: MAX_LABELS_PER_USER + 1 }, () => newId());
    expect(setNoteLabelsBodySchema.safeParse({ labelIds: tooMany }).success).to.equal(false);
  });
});
