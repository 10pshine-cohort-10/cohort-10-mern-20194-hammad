import { expect } from 'chai';
import sinon from 'sinon';
import type { NoteImportData } from '../../../src/repositories/note.repository';
import { createTransferService, MAX_IMPORT_NOTES } from '../../../src/services/transfer.service';
import { ConflictError } from '../../../src/utils/AppError';
import { buildNoteRecord, newId } from '../../helpers/factories';

const NOW = new Date('2027-01-05T10:00:00.000Z');

function setup(): {
  service: ReturnType<typeof createTransferService>;
  notes: Record<'findByIdForUser' | 'findAllForExport' | 'importForUser', sinon.SinonStub>;
  labels: Record<'findAllByUser' | 'create', sinon.SinonStub>;
  saved: () => NoteImportData[];
} {
  const notes = {
    findByIdForUser: sinon.stub(),
    findAllForExport: sinon.stub(),
    importForUser: sinon
      .stub()
      .callsFake((_user: string, items: unknown[]) => Promise.resolve(items.length)),
  };
  const labels = {
    findAllByUser: sinon.stub().resolves([]),
    create: sinon
      .stub()
      .callsFake((_user: string, name: string) => Promise.resolve({ id: `id-${name}`, name })),
  };
  return {
    service: createTransferService({ notes, labels }),
    notes,
    labels,
    saved: () => notes.importForUser.firstCall.args[1] as NoteImportData[],
  };
}

const fileOf = (notes: unknown, version: unknown = 1): Buffer =>
  Buffer.from(JSON.stringify({ version, notes }));

describe('transfer service', () => {
  const userId = newId();
  let clock: sinon.SinonFakeTimers;

  beforeEach(() => {
    clock = sinon.useFakeTimers({ now: NOW, toFake: ['Date'] });
  });
  afterEach(() => clock.restore());

  describe('export', () => {
    it('exportNote gives one note in the chosen format', async () => {
      const { service, notes } = setup();
      const note = buildNoteRecord({ title: 'My plan' });
      notes.findByIdForUser.resolves(note);

      expect(await service.exportNote(userId, note.id, 'txt')).to.deep.equal({
        filename: 'my-plan.txt',
        body: 'My plan\n\nMilk and bread\n',
      });
      expect(await service.exportNote(userId, note.id, 'md')).to.deep.equal({
        filename: 'my-plan.md',
        body: '# My plan\n\nMilk and **bread**\n',
      });
      const json = await service.exportNote(userId, note.id, 'json');
      expect(json.filename).to.equal('my-plan.json');
      expect(JSON.parse(json.body)).to.have.nested.property('notes[0].title', 'My plan');
      expect(notes.findByIdForUser).to.have.always.been.calledWithExactly(note.id, userId);
    });

    it('exportNote answers 404 for a note that is not the user’s', async () => {
      const { service, notes } = setup();
      notes.findByIdForUser.resolves(null);
      const err: unknown = await service
        .exportNote(userId, newId(), 'txt')
        .catch((e: unknown) => e);
      expect(err).to.include({ statusCode: 404, code: 'NOTE_NOT_FOUND' });
    });

    it('exportAll names the file by date, and its notes can be imported again', async () => {
      const { service, notes, saved } = setup();
      notes.findAllForExport.resolves([
        buildNoteRecord({ title: 'A', isPinned: true, color: 'teal' }),
        buildNoteRecord({ title: 'B', labels: [{ id: newId(), name: 'Work' }] }),
      ]);

      const file = await service.exportAll(userId);
      expect(file).to.include({ filename: 'inkwell-notes-2027-01-05.json', count: 2 });

      const result = await service.importNotes(userId, Buffer.from(file.body));
      expect(result).to.deep.equal({ imported: 2, skipped: 0, errors: [] });
      expect(saved()[0]).to.include({ title: 'A', isPinned: true, color: 'teal' });
      expect(saved()[0]?.createdAt.toISOString()).to.equal('2027-01-01T00:00:00.000Z');
      expect(saved()[1]).to.include({ title: 'B', contentText: 'Milk and bread' });
      expect(saved()[1]?.labels).to.deep.equal(['id-Work']);
    });
  });

  describe('import', () => {
    it('refuses anything that is not an export file', async () => {
      const { service, notes } = setup();
      const files = [
        Buffer.from('not json'),
        Buffer.from('null'),
        Buffer.from('[]'),
        Buffer.from([0x7b, 0xff, 0xfe]),
        Buffer.alloc(0),
        fileOf([], 2),
        fileOf('notes'),
      ];
      for (const file of files) {
        const err: unknown = await service.importNotes(userId, file).catch((e: unknown) => e);
        expect(err).to.include({ statusCode: 400, code: 'INVALID_IMPORT_FILE' });
      }
      expect(notes.importForUser).to.not.have.been.called;
    });

    it('accepts a byte order mark and an export without notes', async () => {
      const { service } = setup();
      const file = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), fileOf([])]);
      expect(await service.importNotes(userId, file)).to.deep.equal({
        imported: 0,
        skipped: 0,
        errors: [],
      });
    });

    it('sanitizes the HTML and derives the text itself', async () => {
      const { service, saved } = setup();
      const content =
        '<p onclick="steal()">Hi<script>alert(1)</script></p><img src=x onerror=alert(1)>' +
        '<a href="javascript:alert(1)">x</a>';
      await service.importNotes(userId, fileOf([{ content, contentText: 'fake', user: 'other' }]));

      expect(saved()[0]?.content).to.match(/^<p>Hi<\/p><a [^>]*>x<\/a>$/);
      expect(saved()[0]?.content).to.not.match(/script|onclick|onerror|img/);
      expect(saved()[0]?.contentText).to.equal('Hi\nx');
      expect(saved()[0]).to.not.have.property('user');
    });

    it('leaves out bad notes, says which and why, and imports the rest', async () => {
      const { service, saved } = setup();
      const result = await service.importNotes(
        userId,
        fileOf([
          { title: 'Good' },
          'text',
          { title: 'x'.repeat(256) },
          { title: ' ', content: '<p></p>' },
          { title: 'Bad colour', color: 'neon' },
          { title: 'Long', content: '<a href="https://a.test">x</a>'.repeat(3000) },
          { title: 'List', type: 'checklist', checklist: [{ text: 'a' }, { text: ' ' }] },
        ]),
      );

      expect(result).to.include({ imported: 2, skipped: 5 });
      expect(result.errors).to.deep.equal([
        { note: 2, message: 'This is not a note' },
        { note: 3, message: 'title: Title must be at most 255 characters' },
        { note: 4, message: 'The note is empty' },
        { note: 5, message: 'color: Choose one of the palette colours' },
        { note: 6, message: 'content: The note is too long' },
      ]);
      expect(saved().map((note) => note.title)).to.deep.equal(['Good', 'List']);
      expect(saved()[1]?.checklist).to.deep.equal([{ text: 'a', isChecked: false, position: 0 }]);
    });

    it('takes the first 500 notes and reports the rest', async () => {
      const { service } = setup();
      const many = Array.from({ length: MAX_IMPORT_NOTES + 3 }, (_, i) => ({ title: `n${i}` }));
      const result = await service.importNotes(userId, fileOf(many));
      expect(result).to.deep.equal({
        imported: 500,
        skipped: 3,
        errors: [{ note: null, message: 'Only the first 500 notes of a file are imported' }],
      });
    });

    it('uses existing labels whatever their case and creates each missing one once', async () => {
      const { service, labels, saved } = setup();
      labels.findAllByUser.resolves([{ id: 'work-id', name: 'Work' }]);
      await service.importNotes(
        userId,
        fileOf([
          { title: 'a', labels: ['work', 'WORK', 'Home'] },
          { title: 'b', labels: ['home'] },
          { title: '', labels: ['Never'] },
        ]),
      );
      expect(labels.create).to.have.been.calledOnceWithExactly(userId, 'Home');
      expect(saved().map((note) => note.labels)).to.deep.equal([
        ['work-id', 'id-Home'],
        ['id-Home'],
      ]);
    });

    it('finds a label that was created at the same moment', async () => {
      const { service, labels, saved } = setup();
      labels.create.rejects(new ConflictError('Exists', 'LABEL_EXISTS'));
      labels.findAllByUser.onSecondCall().resolves([{ id: 'theirs', name: 'New' }]);
      await service.importNotes(userId, fileOf([{ title: 'a', labels: ['New'] }]));
      expect(saved()[0]?.labels).to.deep.equal(['theirs']);

      labels.create.rejects(new Error('db down'));
      await expect(
        service.importNotes(userId, fileOf([{ title: 'a', labels: ['Other'] }])),
      ).to.be.rejectedWith('db down');
    });

    it('stops creating labels at the limit, but still imports the note', async () => {
      const { service, labels, saved } = setup();
      labels.findAllByUser.resolves(
        Array.from({ length: 100 }, (_, i) => ({ id: `l${i}`, name: `Label ${i}` })),
      );
      const result = await service.importNotes(
        userId,
        fileOf([{ title: 'a', labels: ['Label 7', 'One more'] }]),
      );
      expect(labels.create).to.not.have.been.called;
      expect(saved()[0]?.labels).to.deep.equal(['l7']);
      expect(result).to.deep.equal({
        imported: 1,
        skipped: 0,
        errors: [{ note: null, message: 'Some labels were left out: you can have at most 100' }],
      });
    });

    it('keeps dates, but none in the future, and never re-sends a past reminder', async () => {
      const { service, saved } = setup();
      const [past, soon] = ['2026-12-01T08:00:00.000Z', '2027-02-01T08:00:00.000Z'];
      await service.importNotes(
        userId,
        fileOf([
          { title: 'a', createdAt: past, updatedAt: soon, reminderAt: soon },
          { title: 'b', updatedAt: past, reminderAt: past },
          { title: 'c', reminderAt: '2099-01-01T00:00:00Z', isPinned: true, isArchived: true },
        ]),
      );
      const [a, b, c] = saved();
      expect(a?.createdAt).to.deep.equal(new Date(past));
      expect(a?.updatedAt).to.deep.equal(NOW);
      expect(a?.reminderAt).to.deep.equal(new Date(soon));
      expect(a?.reminderSentAt).to.equal(null);
      expect(b?.createdAt).to.deep.equal(new Date(past));
      expect(b?.reminderSentAt).to.deep.equal(new Date(past));
      expect(c).to.include({ reminderAt: null, isPinned: false, isArchived: true });
      expect(c?.createdAt).to.deep.equal(NOW);
    });

    it('counts notes the database refused as skipped', async () => {
      const { service, notes } = setup();
      notes.importForUser.resolves(1);
      expect(
        await service.importNotes(userId, fileOf([{ title: 'a' }, { title: 'b' }])),
      ).to.include({ imported: 1, skipped: 1 });
    });
  });
});
