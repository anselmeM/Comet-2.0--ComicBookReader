import { asRoute } from '@/test/api-helpers';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockDb, mockLogger } = vi.hoisted(() => ({
  mockDb: { $queryRaw: vi.fn() },
  mockLogger: { error: vi.fn() },
}));

vi.mock('@/lib/db', () => ({ db: mockDb }));
vi.mock('@/lib/logger', () => ({ logger: mockLogger }));

import * as routeModule from './route';
const { GET } = asRoute(routeModule);

describe('GET /api/health', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reports the app and database as up when the query succeeds', async () => {
    mockDb.$queryRaw.mockResolvedValue(1);

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      status: 'UP',
      services: { database: 'UP' },
    });
    expect(Number.isFinite(Date.parse(body.timestamp))).toBe(true);
    expect(Number.isFinite(body.uptime)).toBe(true);
  });

  it('reports database failure and logs the cause', async () => {
    const error = new Error('database unavailable');
    mockDb.$queryRaw.mockRejectedValue(error);

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body).toMatchObject({
      status: 'DOWN',
      services: { database: 'DOWN' },
      error: 'database unavailable',
    });
    expect(mockLogger.error).toHaveBeenCalledWith('Healthcheck failed', {}, error);
  });
});
