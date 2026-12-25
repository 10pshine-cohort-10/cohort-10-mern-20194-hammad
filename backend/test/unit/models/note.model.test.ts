import { expect } from 'chai';
import { Types } from 'mongoose';
import { MAX_TITLE_LENGTH, Note } from '../../../src/models/note.model';

describe('Note model', () => {
  it('applies the defaults every later step relies on', () => {
    const note = new Note({ user: new Types.ObjectId(), title: '  Hi  ' });

    expect(note.validateSync()).to.equal(undefined);
    expect(note.toObject()).to.include({
      title: 'Hi',
      content: '',
      contentText: '',
      type: 'text',
      color: 'default',
      isPinned: false,
      isArchived: false,
      trashedAt: null,
      position: 0,
      reminderAt: null,
      reminderSentAt: null,
    });
    expect(note.checklist).to.have.length(0);
    expect(note.labels).to.have.length(0);
    expect(note.attachments).to.have.length(0);
  });

  it('requires an owner and enforces the title length and the type enum', () => {
    const errors = new Note({
      title: 'x'.repeat(MAX_TITLE_LENGTH + 1),
      type: 'drawing',
      color: '#ff0000',
    }).validateSync()?.errors;

    expect(errors).to.have.all.keys('user', 'title', 'type', 'color');
  });

  it('validates embedded checklist items', () => {
    const errors = new Note({
      user: new Types.ObjectId(),
      checklist: [{ text: 'x'.repeat(501) }, {}],
    }).validateSync()?.errors;

    expect(errors).to.include.keys('checklist.0.text', 'checklist.1.text');
  });

  it('declares the indexes from the data model', () => {
    const indexes = Note.schema.indexes().map(([fields]) => fields);

    expect(indexes).to.deep.include({
      user: 1,
      isArchived: 1,
      trashedAt: 1,
      isPinned: -1,
      position: 1,
    });
    expect(indexes).to.deep.include({ user: 1, reminderAt: 1 });
    expect(indexes).to.deep.include({ reminderSentAt: 1, reminderAt: 1 });
    expect(indexes).to.deep.include({ user: 1, labels: 1 });
    expect(indexes).to.deep.include({ title: 'text', contentText: 'text' });
  });
});
