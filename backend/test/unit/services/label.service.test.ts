import { expect } from 'chai';
import sinon from 'sinon';
import { MAX_LABELS_PER_USER } from '../../../src/models/label.model';
import { createLabelService } from '../../../src/services/label.service';
import { newId } from '../../helpers/factories';

function setup(): {
  labels: Record<
    | 'findAllByUser'
    | 'countByUser'
    | 'countOwnedByUser'
    | 'create'
    | 'renameForUser'
    | 'deleteForUser'
    | 'deleteAllByUser',
    sinon.SinonStub
  >;
  notes: { removeLabelFromAll: sinon.SinonStub };
  service: ReturnType<typeof createLabelService>;
} {
  const labels = {
    findAllByUser: sinon.stub(),
    countByUser: sinon.stub().resolves(0),
    countOwnedByUser: sinon.stub(),
    create: sinon.stub(),
    renameForUser: sinon.stub(),
    deleteForUser: sinon.stub(),
    deleteAllByUser: sinon.stub(),
  };
  const notes = { removeLabelFromAll: sinon.stub().resolves(2) };
  return { labels, notes, service: createLabelService({ labels, notes }) };
}

const failure = (promise: Promise<unknown>): Promise<unknown> =>
  promise.then(
    () => expect.fail('expected a rejection'),
    (err: unknown) => err,
  );

describe('label service', () => {
  const userId = newId();
  const labelId = newId();
  const label = { id: labelId, name: 'Work' };

  it('list() returns the user’s labels', async () => {
    const { labels, service } = setup();
    labels.findAllByUser.resolves([label]);
    expect(await service.list(userId)).to.deep.equal([label]);
    expect(labels.findAllByUser).to.have.been.calledOnceWithExactly(userId);
  });

  it('create() makes the label while the user is under the limit', async () => {
    const { labels, service } = setup();
    labels.create.resolves(label);
    expect(await service.create(userId, 'Work')).to.equal(label);
    expect(labels.create).to.have.been.calledOnceWithExactly(userId, 'Work');
  });

  it('create() answers 409 LABEL_LIMIT_REACHED at the limit', async () => {
    const { labels, service } = setup();
    labels.countByUser.resolves(MAX_LABELS_PER_USER);
    expect(await failure(service.create(userId, 'One more'))).to.include({
      statusCode: 409,
      code: 'LABEL_LIMIT_REACHED',
    });
    expect(labels.create).to.not.have.been.called;
  });

  it('rename() answers the renamed label, or 404', async () => {
    const { labels, service } = setup();
    labels.renameForUser.resolves({ ...label, name: 'Job' });
    expect(await service.rename(userId, labelId, 'Job')).to.deep.equal({
      id: labelId,
      name: 'Job',
    });
    expect(labels.renameForUser).to.have.been.calledOnceWithExactly(labelId, userId, 'Job');

    labels.renameForUser.resolves(null);
    expect(await failure(service.rename(userId, labelId, 'Job'))).to.include({
      statusCode: 404,
      code: 'LABEL_NOT_FOUND',
    });
  });

  it('remove() deletes the label, then takes it off the user’s notes', async () => {
    const { labels, notes, service } = setup();
    labels.deleteForUser.resolves(true);

    expect(await service.remove(userId, labelId)).to.equal(2);
    expect(labels.deleteForUser).to.have.been.calledOnceWithExactly(labelId, userId);
    expect(notes.removeLabelFromAll).to.have.been.calledOnceWithExactly(userId, labelId);
    expect(labels.deleteForUser).to.have.been.calledBefore(notes.removeLabelFromAll);
  });

  it('remove() answers 404 and changes no notes when there is no such label', async () => {
    const { labels, notes, service } = setup();
    labels.deleteForUser.resolves(false);
    expect(await failure(service.remove(userId, labelId))).to.include({ code: 'LABEL_NOT_FOUND' });
    expect(notes.removeLabelFromAll).to.not.have.been.called;
  });
});
