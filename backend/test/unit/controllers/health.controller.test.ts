import { expect } from 'chai';
import { createHealthController } from '../../../src/controllers/health.controller';
import { mockRequest, mockResponse } from '../../helpers/mockReqRes';

describe('health controller', () => {
  const fixedNow = new Date('2027-01-01T00:00:00.000Z');

  function callGetHealth(dbUp: boolean): ReturnType<typeof mockResponse> {
    const controller = createHealthController({
      isDbConnected: () => dbUp,
      now: () => fixedNow,
      uptime: () => 12.6,
    });
    const res = mockResponse();
    void controller.getHealth(mockRequest(), res, () => undefined);
    return res;
  }

  it('reports ok with the database up, rounded uptime and an ISO timestamp', () => {
    const res = callGetHealth(true);

    expect(res.json).to.have.been.calledOnceWithExactly({
      success: true,
      data: { status: 'ok', db: 'up', uptime: 13, timestamp: '2027-01-01T00:00:00.000Z' },
    });
  });

  it('reports the database as down when it is not connected', () => {
    const res = callGetHealth(false);

    expect(res.json).to.have.been.calledOnceWithExactly({
      success: true,
      data: { status: 'ok', db: 'down', uptime: 13, timestamp: '2027-01-01T00:00:00.000Z' },
    });
  });
});
