import { expect } from 'chai';
import { buildNoteFilter, buildNoteSort, searchModeFor } from '../../../src/repositories/noteQuery';
import { escapeRegex } from '../../../src/utils/escapeRegex';

const active = { user: 'u1', isArchived: false, trashedAt: null };

describe('note query', () => {
  it('searchModeFor: full text from three characters on', () => {
    expect(searchModeFor(undefined)).to.equal('substring');
    expect(searchModeFor('ab')).to.equal('substring');
    expect(searchModeFor('abc')).to.equal('text');
  });

  describe('buildNoteFilter', () => {
    it('without options: only the owner’s active notes', () => {
      expect(buildNoteFilter('u1', {})).to.deep.equal(active);
    });

    it('adds each filter that is set', () => {
      expect(
        buildNoteFilter('u1', { color: 'red', type: 'checklist', label: 'l1', sort: 'title' }),
      ).to.deep.equal({ ...active, color: 'red', type: 'checklist', labels: 'l1' });
    });

    it('long searches use $text', () => {
      const filter = buildNoteFilter('u1', { q: 'milk' });
      expect(filter).to.include(active);
      expect(filter['$text']).to.include({ $search: 'milk' });
    });

    it('short searches match title or text literally, ignoring case', () => {
      const { $or } = buildNoteFilter('u1', { q: '.*' }) as {
        $or: [{ title: RegExp }, { contentText: RegExp }];
      };
      expect($or[0].title.test('a.*b')).to.equal(true);
      expect($or[0].title.test('anything')).to.equal(false);
      expect($or[1].contentText.flags).to.equal('i');
    });
  });

  describe('buildNoteSort', () => {
    it('defaults to pinned first, then the last edited', () => {
      expect(buildNoteSort({})).to.deep.equal({ isPinned: -1, updatedAt: -1, _id: -1 });
    });

    it('full-text results are ranked by score unless a sort is chosen', () => {
      expect(buildNoteSort({}, 'text')).to.have.deep.property('score', { $meta: 'textScore' });
      expect(buildNoteSort({ sort: 'created' }, 'text')).to.deep.equal({
        isPinned: -1,
        createdAt: -1,
        _id: -1,
      });
      expect(buildNoteSort({}, 'substring')).to.have.property('updatedAt', -1);
    });

    it('title and manual go up by default; order overrides', () => {
      expect(buildNoteSort({ sort: 'title' })).to.include({ title: 1 });
      expect(buildNoteSort({ sort: 'manual' })).to.include({ position: 1 });
      expect(buildNoteSort({ sort: 'title', order: 'desc' })).to.include({ title: -1 });
      expect(buildNoteSort({ order: 'asc' })).to.include({ updatedAt: 1 });
    });
  });

  it('escapeRegex: every special character matches itself', () => {
    const special = String.raw`\^$.*+?()[]{}|`;
    expect(new RegExp(`^${escapeRegex(special)}$`).test(special)).to.equal(true);
    expect(escapeRegex('plain text-1')).to.equal('plain text-1');
  });
});
