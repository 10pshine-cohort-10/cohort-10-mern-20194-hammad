import { expect } from 'chai';
import sinon from 'sinon';
import type { JsonRequest } from '../../../src/config/groq';
import {
  cleanTitle,
  createAiService,
  MAX_AI_INPUT,
  type AiService,
} from '../../../src/services/ai.service';

const WORK = { id: 'l1', name: 'Work' };
const HOME = { id: 'l2', name: 'Home' };

describe('ai service', () => {
  function setup(answer: unknown): {
    service: AiService;
    askJson: sinon.SinonStub;
    findAllByUser: sinon.SinonStub;
    sent: () => Record<string, unknown>;
  } {
    const askJson = sinon.stub().resolves(answer);
    const findAllByUser = sinon.stub().resolves([HOME, WORK]);
    const service = createAiService({ ai: { askJson }, labels: { findAllByUser } });
    const sent = (): Record<string, unknown> =>
      (askJson.lastCall.args[0] as JsonRequest<unknown>).data;
    return { service, askJson, findAllByUser, sent };
  }

  it('cleanTitle: one line, no quotes or full stop, at most 60 characters', () => {
    expect(cleanTitle(' "Trip to\n Hunza." ')).to.equal('Trip to Hunza');
    expect(cleanTitle('And then...')).to.equal('And then...');
    expect(cleanTitle(`“'Ada's "list"'”`)).to.equal(`Ada's "list`);
    expect(cleanTitle('"""')).to.equal('');
    expect(cleanTitle(`${'word '.repeat(12)}longer`)).to.equal('word '.repeat(12).trim());
    expect(cleanTitle('x'.repeat(80))).to.equal('x'.repeat(60));
  });

  it('generateTitle: sends the start of the plain text', async () => {
    const { service, sent } = setup({ title: '"Groceries"' });
    expect(await service.generateTitle({ content: '<p>Milk &amp; <b>eggs</b></p>' })).to.equal(
      'Groceries',
    );
    expect(sent()).to.deep.equal({ note: 'Milk & eggs' });
    await service.generateTitle({ content: `<p>${'a'.repeat(MAX_AI_INPUT + 50)}</p>` });
    expect(sent().note).to.have.length(MAX_AI_INPUT);
  });

  it('an empty note is refused without asking', async () => {
    const { service, askJson } = setup({});
    const code = { code: 'NOTE_EMPTY', statusCode: 400 };
    for (const run of [
      () => service.generateTitle({ content: '<p></p>' }),
      () => service.fixGrammar({ content: '' }),
      () => service.suggestTags('u1', { title: '', content: '', labelIds: [] }),
    ]) {
      await expect(run()).to.eventually.be.rejected.and.include(code);
    }
    expect(askJson).to.not.have.been.called;
  });

  it('an empty title is a failure', async () => {
    const { service } = setup({ title: ' "" ' });
    await expect(service.generateTitle({ content: 'x' })).to.eventually.be.rejected.and.include({
      code: 'AI_FAILED',
    });
  });

  it('fixGrammar: sanitizes what comes back and says whether anything changed', async () => {
    const { service, askJson, sent } = setup({
      html: '<p onclick="x()">I have an apple<script>alert(1)</script></p>',
    });
    const content = '<p>I has a apple</p>';
    expect(await service.fixGrammar({ content })).to.deep.equal({
      content: '<p>I have an apple</p>',
      changed: true,
    });
    expect(sent()).to.deep.equal({ html: content });

    askJson.resolves({ html: content });
    expect(await service.fixGrammar({ content })).to.deep.equal({ content, changed: false });
  });

  it('fixGrammar: refuses an answer that lost most of the note', async () => {
    const { service } = setup({ html: '<p>Fine.</p>' });
    await expect(
      service.fixGrammar({ content: '<p>One sentence. Another sentence.</p>' }),
    ).to.eventually.be.rejected.and.include({ code: 'AI_FAILED' });
  });

  it('suggestTags: matches labels the user has, skips the rest, at most three', async () => {
    const { service, findAllByUser, sent } = setup({
      labels: ['home', 'WORK', '#Travel', 'travel', ' ', 'x'.repeat(51), 'Food', 'Extra'],
    });
    expect(
      await service.suggestTags('u1', { title: 'Trip', content: '', labelIds: ['l2'] }),
    ).to.deep.equal([WORK, { id: null, name: 'Travel' }, { id: null, name: 'Food' }]);
    expect(findAllByUser).to.have.been.calledOnceWithExactly('u1');
    expect(sent()).to.deep.equal({
      title: 'Trip',
      note: '',
      existingLabels: ['Work'],
      alreadyOnNote: ['Home'],
    });
  });
});
