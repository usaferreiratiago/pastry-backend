import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/database/prisma.service';

interface LiveResponseBody {
  status: 'ok';
}

interface ReadyResponseBody {
  status: 'ready';
}

describe('HealthModule (e2e)', () => {
  let app: INestApplication<App>;
  let queryRawMock: jest.Mock;

  beforeAll(async () => {
    queryRawMock = jest.fn();

    const prismaMock = {
      $connect: jest.fn().mockResolvedValue(undefined),
      $disconnect: jest.fn().mockResolvedValue(undefined),
      $queryRaw: queryRawMock,
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    await app.init();
  });

  beforeEach(() => {
    // Reset the $queryRaw mock so each test starts with a clean, healthy DB.
    queryRawMock.mockReset();
    queryRawMock.mockResolvedValue([{ '?column?': 1 }]);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  // -------------------------------------------------------------------------
  // GET /api/v1/health/live
  // -------------------------------------------------------------------------

  it('GET /health/live returns 200 with { status: "ok" }', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/health/live')
      .expect(200);

    const body = res.body as LiveResponseBody;
    expect(body).toEqual({ status: 'ok' });
    expect(res.type).toBe('application/json');
  });

  it('GET /health/live works without an Authorization header (@Public)', async () => {
    // The route is @Public() — no Bearer token is required.
    await request(app.getHttpServer())
      .get('/api/v1/health/live')
      .expect(200)
      .expect({ status: 'ok' });
  });

  it('GET /health/live does not touch the database', async () => {
    // Even with a rejecting $queryRaw, /live must succeed because it does not
    // depend on the DB at all.
    queryRawMock.mockReset();
    queryRawMock.mockRejectedValue(new Error('database is unreachable'));

    await request(app.getHttpServer())
      .get('/api/v1/health/live')
      .expect(200)
      .expect({ status: 'ok' });

    expect(queryRawMock).not.toHaveBeenCalled();
  });

  it('GET /health/live tolerates an invalid Bearer token (@Public short-circuits)', async () => {
    // JwtAuthGuard returns true before any token inspection when the handler
    // is decorated with @Public(), so an arbitrary token must not break the
    // request.
    await request(app.getHttpServer())
      .get('/api/v1/health/live')
      .set('Authorization', 'Bearer not-a-real-jwt')
      .expect(200)
      .expect({ status: 'ok' });
  });

  // -------------------------------------------------------------------------
  // GET /api/v1/health/ready
  // -------------------------------------------------------------------------

  it('GET /health/ready returns 200 with { status: "ready" } when the DB responds', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/health/ready')
      .expect(200);

    const body = res.body as ReadyResponseBody;
    expect(body).toEqual({ status: 'ready' });
    expect(res.type).toBe('application/json');
  });

  it('GET /health/ready calls $queryRaw exactly once per request', async () => {
    await request(app.getHttpServer()).get('/api/v1/health/ready').expect(200);

    expect(queryRawMock).toHaveBeenCalledTimes(1);
  });

  it('GET /health/ready works without an Authorization header (@Public)', async () => {
    // The route is @Public() — no Bearer token is required.
    await request(app.getHttpServer())
      .get('/api/v1/health/ready')
      .expect(200)
      .expect({ status: 'ready' });
  });

  it('GET /health/ready returns 500 when $queryRaw rejects', async () => {
    queryRawMock.mockRejectedValue(new Error('database is unreachable'));

    await request(app.getHttpServer()).get('/api/v1/health/ready').expect(500);
  });

  it('GET /health/ready recovers after a transient DB failure', async () => {
    // First call rejects (mockRejectedValueOnce), second call uses the
    // default resolved value set in beforeEach — reflecting that the
    // readiness probe has no long-lived connection state.
    queryRawMock.mockRejectedValueOnce(new Error('transient failure'));

    await request(app.getHttpServer()).get('/api/v1/health/ready').expect(500);

    await request(app.getHttpServer())
      .get('/api/v1/health/ready')
      .expect(200)
      .expect({ status: 'ready' });
  });

  // -------------------------------------------------------------------------
  // Prefix and routing
  // -------------------------------------------------------------------------

  it('health routes are mounted under the /api/v1 global prefix', async () => {
    // Prefixed paths work
    await request(app.getHttpServer()).get('/api/v1/health/live').expect(200);

    await request(app.getHttpServer()).get('/api/v1/health/ready').expect(200);

    // Unprefixed paths are not registered
    await request(app.getHttpServer()).get('/health/live').expect(404);

    await request(app.getHttpServer()).get('/health/ready').expect(404);
  });
});
