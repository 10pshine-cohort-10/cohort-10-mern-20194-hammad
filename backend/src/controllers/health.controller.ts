import type { Request, RequestHandler, Response } from 'express';
import type { ApiSuccess } from '../types/api';

export interface HealthData {
  status: 'ok';
  db: 'up' | 'down';
  uptime: number;
  timestamp: string;
}

export interface HealthControllerDeps {
  isDbConnected: () => boolean;
  now?: () => Date;
  uptime?: () => number;
}

export interface HealthController {
  getHealth: RequestHandler;
}

export function createHealthController({
  isDbConnected,
  now = () => new Date(),
  uptime = () => process.uptime(),
}: HealthControllerDeps): HealthController {
  return {
    getHealth(_req: Request, res: Response<ApiSuccess<HealthData>>): void {
      res.json({
        success: true,
        data: {
          status: 'ok',
          db: isDbConnected() ? 'up' : 'down',
          uptime: Math.round(uptime()),
          timestamp: now().toISOString(),
        },
      });
    },
  };
}
