import { expect } from 'chai';
import sinon from 'sinon';
import { createFileStorage, noFiles, type StoredFile } from '../../../src/config/cloudinary';
import { mockLogger } from '../../helpers/mockReqRes';

const CONFIG = {
  CLOUDINARY_CLOUD_NAME: 'cloud',
  CLOUDINARY_API_KEY: 'key',
  CLOUDINARY_API_SECRET: 'top-secret',
};
const image: StoredFile = { publicId: 'inkwell/u1/a', kind: 'image' };
const file: StoredFile = { publicId: 'inkwell/u1/b.pdf', kind: 'file' };
const content = Buffer.from('x');

describe('file storage', () => {
  function setup(config: Partial<typeof CONFIG> = CONFIG) {
    const log = mockLogger();
    const api = {
      upload: sinon.stub().resolves({ secure_url: 'https://cdn.test/a.png' }),
      destroy: sinon.stub().resolves({ result: 'ok' }),
    };
    const storage = createFileStorage(
      {
        CLOUDINARY_CLOUD_NAME: undefined,
        CLOUDINARY_API_KEY: undefined,
        CLOUDINARY_API_SECRET: undefined,
        ...config,
      },
      log,
      api,
    );
    return { log, api, storage };
  }

  it('uploads pictures and other files as their own kind', async () => {
    const { api, storage } = setup();
    expect(await storage.upload(content, image)).to.deep.equal({ url: 'https://cdn.test/a.png' });
    expect(api.upload.firstCall.args[0]).to.equal(content);
    expect(api.upload.firstCall.args[1]).to.include({
      cloud_name: 'cloud',
      api_key: 'key',
      public_id: 'inkwell/u1/a',
      resource_type: 'image',
    });
    expect(api.upload.firstCall.args[1]).to.not.have.property('transformation');

    await storage.upload(content, file);
    expect(api.upload.secondCall.args[1]).to.include({ resource_type: 'raw' });
    await storage.upload(content, image, { square: 400 });
    expect(api.upload.thirdCall.args[1]).to.deep.include({
      transformation: [{ width: 400, height: 400, crop: 'fill' }],
    });
  });

  it('answers 502 when it fails, 400 for a broken picture, and logs why the account is refused', async () => {
    const { api, log, storage } = setup();
    api.upload.rejects(Object.assign(new Error('Unknown API key 123456789'), { status: 401 }));
    await expect(storage.upload(content, image)).to.be.rejected.and.eventually.include({
      statusCode: 502,
      code: 'UPLOAD_FAILED',
    });
    expect(log.error).to.have.been.calledOnceWithExactly(
      { kind: 'image', status: 401, reason: 'Unknown API key ***' },
      'file.upload_failed',
    );

    api.upload.rejects(Object.assign(new Error('Unexpected status'), { status: 403 }));
    await expect(storage.upload(content, image)).to.be.rejected;
    expect(log.error.secondCall.args[0])
      .to.have.property('reason')
      .that.matches(/permission/);

    api.upload.rejects(Object.assign(new Error('Invalid image file'), { status: 400 }));
    await expect(storage.upload(content, image)).to.be.rejected.and.eventually.include({
      statusCode: 400,
      code: 'INVALID_FILE',
    });
    await expect(storage.upload(content, file)).to.be.rejected.and.eventually.include({
      statusCode: 502,
    });
  });

  it('removes files, also when some of them fail', async () => {
    const { api, log, storage } = setup();
    api.destroy.onSecondCall().rejects({ http_code: 500 });
    const files = [image, file, ...Array.from({ length: 6 }, () => image)];
    await storage.remove(files);
    expect(api.destroy).to.have.callCount(8);
    expect(api.destroy.firstCall.args[0]).to.equal('inkwell/u1/a');
    expect(api.destroy.firstCall.args[1]).to.include({ resource_type: 'image', invalidate: true });
    expect(api.destroy.secondCall.args[1]).to.include({ resource_type: 'raw' });
    expect(log.error).to.have.been.calledOnceWithExactly(
      { publicId: 'inkwell/u1/b.pdf', status: 500 },
      'file.remove_failed',
    );
  });

  it('without settings: uploads answer 503, removing only logs', async () => {
    const { api, log, storage } = setup({});
    await expect(storage.upload(content, image)).to.be.rejected.and.eventually.include({
      statusCode: 503,
      code: 'UPLOADS_UNAVAILABLE',
    });
    await storage.remove([image]);
    await storage.remove([]);
    expect(log.warn).to.have.been.calledOnceWithExactly({ count: 1 }, 'file.remove_skipped');
    expect(api.upload).to.not.have.been.called;
    expect(api.destroy).to.not.have.been.called;
    await noFiles.remove([image]);
  });
});
