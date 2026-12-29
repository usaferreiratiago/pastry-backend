import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { AttendanceEventType } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/database/prisma.service';

interface StoredUser {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  isPlatformAdmin: boolean;
  mfaEnabled: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredMembership {
  id: string;
  tenantId: string;
  userId: string;
  roleId: string;
  regionId: string | null;
  locationId: string | null;
  status: 'INVITED' | 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
  role: {
    id: string;
    name: string;
    permissions: Array<{ permission: { code: string } }>;
  };
}

interface StoredAttendanceRecord {
  id: string;
  tenantId: string;
  userId: string;
  locationId: string;
  eventType: string;
  reason: string | null;
  sourceIp: string | null;
  recordedAt: Date;
}

interface AuthTokensBody {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

interface AttendanceRecordBody {
  id: string;
  tenantId: string;
  userId: string;
  locationId: string;
  eventType: string;
  reason: string | null;
  sourceIp: string | null;
  recordedAt: string;
}

// Enumerate valid AttendanceEventType values at runtime so the tests stay
// resilient if the enum grows or is renamed.
const VALID_EVENT_TYPES = Object.values(AttendanceEventType);
const VALID_EVENT_TYPE = VALID_EVENT_TYPES[0];
const INVALID_EVENT_TYPE = 'NOT_A_REAL_ATTENDANCE_EVENT';

describe('WorkforceModule (e2e)', () => {
  let app: INestApplication<App>;
  let reviewerToken: string;
  let employeeToken: string;

  const activeTenantId = '11111111-1111-4111-8111-111111111111';
  const otherTenantId = '22222222-2222-4222-8222-222222222222';

  const reviewerUserId = '33333333-3333-4333-8333-333333333333';
  const reviewerEmail = 'timeclock-reviewer@pastrybrand.com';
  const reviewerPassword = 'StrongPassword123!';

  const employeeUserId = '44444444-4444-4444-8444-444444444444';
  const employeeEmail = 'timeclock-employee@pastrybrand.com';
  const employeePassword = 'StrongPassword123!';

  const locationId = '55555555-5555-4555-8555-555555555555';

  const usersByEmail = new Map<string, StoredUser>();
  const usersById = new Map<string, StoredUser>();
  const membershipsByKey = new Map<string, StoredMembership>();
  const attendanceById = new Map<string, StoredAttendanceRecord>();

  const prismaMock = {
    $connect: jest.fn().mockResolvedValue(undefined),
    $disconnect: jest.fn().mockResolvedValue(undefined),
    $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
    user: {
      findUnique: jest.fn(
        ({ where }: { where: { id?: string; email?: string } }) => {
          let record: StoredUser | null = null;
          if (where.email) {
            record = usersByEmail.get(where.email.toLowerCase()) ?? null;
          } else if (where.id) {
            record = usersById.get(where.id) ?? null;
          }
          return Promise.resolve(record);
        },
      ),
    },
    membership: {
      findUnique: jest.fn(
        ({
          where,
        }: {
          where: { tenantId_userId: { tenantId: string; userId: string } };
        }) => {
          const key = `${where.tenantId_userId.tenantId}:${where.tenantId_userId.userId}`;
          return Promise.resolve(membershipsByKey.get(key) ?? null);
        },
      ),
    },
    refreshToken: {
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn(
        ({
          data,
        }: {
          data: { userId: string; tokenHash: string; expiresAt: Date };
        }) =>
          Promise.resolve({
            id: crypto.randomUUID(),
            userId: data.userId,
            tokenHash: data.tokenHash,
            expiresAt: data.expiresAt,
            revokedAt: null,
            createdAt: new Date(),
          }),
      ),
      update: jest.fn().mockResolvedValue({}),
    },
    attendanceRecord: {
      create: jest.fn(
        ({
          data,
        }: {
          data: {
            tenantId: string;
            userId: string;
            locationId: string;
            eventType: string;
            reason?: string;
            sourceIp?: string;
          };
        }) => {
          const record: StoredAttendanceRecord = {
            id: crypto.randomUUID(),
            tenantId: data.tenantId,
            userId: data.userId,
            locationId: data.locationId,
            eventType: data.eventType,
            reason: data.reason ?? null,
            sourceIp: data.sourceIp ?? null,
            recordedAt: new Date(),
          };
          attendanceById.set(record.id, record);
          return Promise.resolve(record);
        },
      ),
      findMany: jest.fn(
        ({
          where,
          orderBy,
        }: {
          where?: { tenantId?: string; userId?: string };
          orderBy?: { recordedAt?: 'asc' | 'desc' };
        } = {}) => {
          let items = Array.from(attendanceById.values());
          if (where?.tenantId !== undefined) {
            items = items.filter((r) => r.tenantId === where.tenantId);
          }
          if (where?.userId !== undefined) {
            items = items.filter((r) => r.userId === where.userId);
          }
          if (orderBy?.recordedAt) {
            const dir = orderBy.recordedAt === 'asc' ? 1 : -1;
            items.sort(
              (a, b) => dir * (a.recordedAt.getTime() - b.recordedAt.getTime()),
            );
          }
          return Promise.resolve(items);
        },
      ),
    },
  };

  beforeAll(async () => {
    const now = new Date();

    // Reviewer: has timeclock.review (can list attendance)
    const reviewerHash = await bcrypt.hash(reviewerPassword, 10);
    const reviewer: StoredUser = {
      id: reviewerUserId,
      email: reviewerEmail,
      passwordHash: reviewerHash,
      fullName: 'Timeclock Reviewer',
      isPlatformAdmin: false,
      mfaEnabled: false,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    usersByEmail.set(reviewer.email.toLowerCase(), reviewer);
    usersById.set(reviewer.id, reviewer);
    membershipsByKey.set(`${activeTenantId}:${reviewerUserId}`, {
      id: crypto.randomUUID(),
      tenantId: activeTenantId,
      userId: reviewerUserId,
      roleId: crypto.randomUUID(),
      regionId: null,
      locationId: null,
      status: 'ACTIVE',
      role: {
        id: crypto.randomUUID(),
        name: 'Timeclock Reviewer',
        permissions: [{ permission: { code: 'timeclock.review' } }],
      },
    });

    // Employee: authenticated tenant member WITHOUT timeclock.review
    const employeeHash = await bcrypt.hash(employeePassword, 10);
    const employee: StoredUser = {
      id: employeeUserId,
      email: employeeEmail,
      passwordHash: employeeHash,
      fullName: 'Timeclock Employee',
      isPlatformAdmin: false,
      mfaEnabled: false,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    usersByEmail.set(employee.email.toLowerCase(), employee);
    usersById.set(employee.id, employee);
    membershipsByKey.set(`${activeTenantId}:${employeeUserId}`, {
      id: crypto.randomUUID(),
      tenantId: activeTenantId,
      userId: employeeUserId,
      roleId: crypto.randomUUID(),
      regionId: null,
      locationId: null,
      status: 'ACTIVE',
      role: {
        id: crypto.randomUUID(),
        name: 'Timeclock Employee',
        permissions: [{ permission: { code: 'catalog.read' } }],
      },
    });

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

    const reviewerLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: reviewerEmail,
        password: reviewerPassword,
        tenantId: activeTenantId,
      });
    if (reviewerLogin.status !== 200) {
      throw new Error(
        `Workforce test setup failed: reviewer login returned ${reviewerLogin.status} ` +
          JSON.stringify(reviewerLogin.body),
      );
    }
    reviewerToken = (reviewerLogin.body as AuthTokensBody).accessToken;

    const employeeLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: employeeEmail,
        password: employeePassword,
        tenantId: activeTenantId,
      });
    if (employeeLogin.status !== 200) {
      throw new Error(
        `Workforce test setup failed: employee login returned ${employeeLogin.status} ` +
          JSON.stringify(employeeLogin.body),
      );
    }
    employeeToken = (employeeLogin.body as AuthTokensBody).accessToken;
  });

  beforeEach(() => {
    attendanceById.clear();
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  // -------------------------------------------------------------------------
  // POST /api/v1/workforce/attendance
  // -------------------------------------------------------------------------

  it('POST /attendance records a punch with the JWT user, tenant and location', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/workforce/attendance')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ locationId, eventType: VALID_EVENT_TYPE })
      .expect(201);

    const body = res.body as AttendanceRecordBody;
    expect(body.id).toBeDefined();
    expect(body.tenantId).toBe(activeTenantId);
    expect(body.userId).toBe(employeeUserId);
    expect(body.locationId).toBe(locationId);
    expect(body.eventType).toBe(VALID_EVENT_TYPE);
    expect(body.reason).toBeNull();
    expect(body.recordedAt).toBeTruthy();
    expect(attendanceById.size).toBe(1);
  });

  it('POST /attendance records a punch with an optional reason', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/workforce/attendance')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({
        locationId,
        eventType: VALID_EVENT_TYPE,
        reason: 'Clocked in 10 minutes late due to transit delay',
      })
      .expect(201);

    const body = res.body as AttendanceRecordBody;
    expect(body.reason).toBe('Clocked in 10 minutes late due to transit delay');
  });

  it('POST /attendance records a punch for the reviewer user as well (route has no permission gate)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/workforce/attendance')
      .set('Authorization', `Bearer ${reviewerToken}`)
      .send({ locationId, eventType: VALID_EVENT_TYPE })
      .expect(201);

    const body = res.body as AttendanceRecordBody;
    expect(body.userId).toBe(reviewerUserId);
    expect(body.tenantId).toBe(activeTenantId);
  });

  it('POST /attendance stores sourceIp from the request', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/workforce/attendance')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ locationId, eventType: VALID_EVENT_TYPE })
      .expect(201);

    const body = res.body as AttendanceRecordBody;
    // Supertest over the in-memory HTTP server reaches the app from localhost,
    // so sourceIp should be a non-empty string. We do not pin the exact value
    // because it varies between ::1, 127.0.0.1 and ::ffff:127.0.0.1.
    expect(typeof body.sourceIp).toBe('string');
    expect(body.sourceIp?.length ?? 0).toBeGreaterThan(0);
  });

  it('POST /attendance rejects a non-UUID locationId', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/workforce/attendance')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ locationId: 'not-a-uuid', eventType: VALID_EVENT_TYPE })
      .expect(400);
  });

  it('POST /attendance rejects an invalid eventType', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/workforce/attendance')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ locationId, eventType: INVALID_EVENT_TYPE })
      .expect(400);
  });

  it('POST /attendance rejects missing required fields', async () => {
    // Missing locationId
    await request(app.getHttpServer())
      .post('/api/v1/workforce/attendance')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ eventType: VALID_EVENT_TYPE })
      .expect(400);

    // Missing eventType
    await request(app.getHttpServer())
      .post('/api/v1/workforce/attendance')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({ locationId })
      .expect(400);

    // Empty body
    await request(app.getHttpServer())
      .post('/api/v1/workforce/attendance')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({})
      .expect(400);
  });

  it('POST /attendance rejects unknown properties (forbidNonWhitelisted)', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/workforce/attendance')
      .set('Authorization', `Bearer ${employeeToken}`)
      .send({
        locationId,
        eventType: VALID_EVENT_TYPE,
        userId: 'spoofed-user',
      })
      .expect(400);
  });

  it('POST /attendance returns 401 when unauthenticated', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/workforce/attendance')
      .send({ locationId, eventType: VALID_EVENT_TYPE })
      .expect(401);
  });

  // -------------------------------------------------------------------------
  // GET /api/v1/workforce/attendance
  // -------------------------------------------------------------------------

  it('GET /attendance returns only active-tenant records, newest first', async () => {
    const base = Date.now();
    attendanceById.set('att-old', {
      id: 'att-old',
      tenantId: activeTenantId,
      userId: employeeUserId,
      locationId,
      eventType: VALID_EVENT_TYPE,
      reason: null,
      sourceIp: '127.0.0.1',
      recordedAt: new Date(base - 3000),
    });
    attendanceById.set('att-mid', {
      id: 'att-mid',
      tenantId: activeTenantId,
      userId: employeeUserId,
      locationId,
      eventType: VALID_EVENT_TYPE,
      reason: null,
      sourceIp: '127.0.0.1',
      recordedAt: new Date(base - 2000),
    });
    attendanceById.set('att-new', {
      id: 'att-new',
      tenantId: activeTenantId,
      userId: reviewerUserId,
      locationId,
      eventType: VALID_EVENT_TYPE,
      reason: 'Reviewed shift',
      sourceIp: '127.0.0.1',
      recordedAt: new Date(base - 1000),
    });
    attendanceById.set('att-foreign', {
      id: 'att-foreign',
      tenantId: otherTenantId,
      userId: employeeUserId,
      locationId,
      eventType: VALID_EVENT_TYPE,
      reason: null,
      sourceIp: '127.0.0.1',
      recordedAt: new Date(base),
    });

    const res = await request(app.getHttpServer())
      .get('/api/v1/workforce/attendance')
      .set('Authorization', `Bearer ${reviewerToken}`)
      .expect(200);

    const body = res.body as AttendanceRecordBody[];
    expect(Array.isArray(body)).toBe(true);
    expect(body).toHaveLength(3);
    expect(body.map((r) => r.id)).toEqual(['att-new', 'att-mid', 'att-old']);
    expect(body.some((r) => r.tenantId === otherTenantId)).toBe(false);
  });

  it('GET /attendance filters by userId query parameter', async () => {
    const base = Date.now();
    attendanceById.set('emp-1', {
      id: 'emp-1',
      tenantId: activeTenantId,
      userId: employeeUserId,
      locationId,
      eventType: VALID_EVENT_TYPE,
      reason: null,
      sourceIp: '127.0.0.1',
      recordedAt: new Date(base - 2000),
    });
    attendanceById.set('emp-2', {
      id: 'emp-2',
      tenantId: activeTenantId,
      userId: employeeUserId,
      locationId,
      eventType: VALID_EVENT_TYPE,
      reason: null,
      sourceIp: '127.0.0.1',
      recordedAt: new Date(base - 1000),
    });
    attendanceById.set('rev-1', {
      id: 'rev-1',
      tenantId: activeTenantId,
      userId: reviewerUserId,
      locationId,
      eventType: VALID_EVENT_TYPE,
      reason: null,
      sourceIp: '127.0.0.1',
      recordedAt: new Date(base),
    });

    const res = await request(app.getHttpServer())
      .get(`/api/v1/workforce/attendance?userId=${employeeUserId}`)
      .set('Authorization', `Bearer ${reviewerToken}`)
      .expect(200);

    const body = res.body as AttendanceRecordBody[];
    expect(body).toHaveLength(2);
    expect(body.map((r) => r.id)).toEqual(['emp-2', 'emp-1']);
    expect(body.every((r) => r.userId === employeeUserId)).toBe(true);
  });

  it('GET /attendance filters by userId but still respects tenant isolation', async () => {
    // Same userId in another tenant — must not appear
    attendanceById.set('own-record', {
      id: 'own-record',
      tenantId: activeTenantId,
      userId: employeeUserId,
      locationId,
      eventType: VALID_EVENT_TYPE,
      reason: null,
      sourceIp: '127.0.0.1',
      recordedAt: new Date(Date.now() - 1000),
    });
    attendanceById.set('foreign-record', {
      id: 'foreign-record',
      tenantId: otherTenantId,
      userId: employeeUserId,
      locationId,
      eventType: VALID_EVENT_TYPE,
      reason: null,
      sourceIp: '127.0.0.1',
      recordedAt: new Date(),
    });

    const res = await request(app.getHttpServer())
      .get(`/api/v1/workforce/attendance?userId=${employeeUserId}`)
      .set('Authorization', `Bearer ${reviewerToken}`)
      .expect(200);

    const body = res.body as AttendanceRecordBody[];
    expect(body).toHaveLength(1);
    expect(body[0].id).toBe('own-record');
    expect(body[0].tenantId).toBe(activeTenantId);
  });

  it('GET /attendance returns an empty array when no records match the userId filter', async () => {
    const res = await request(app.getHttpServer())
      .get(
        `/api/v1/workforce/attendance?userId=99999999-9999-4999-8999-999999999999`,
      )
      .set('Authorization', `Bearer ${reviewerToken}`)
      .expect(200);

    const body = res.body as AttendanceRecordBody[];
    expect(Array.isArray(body)).toBe(true);
    expect(body).toHaveLength(0);
  });

  it('GET /attendance returns 403 when the user lacks timeclock.review', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/workforce/attendance')
      .set('Authorization', `Bearer ${employeeToken}`)
      .expect(403);
  });

  it('GET /attendance returns 403 for the userId filter when the user lacks timeclock.review', async () => {
    // The permission gate applies regardless of query parameters.
    await request(app.getHttpServer())
      .get(`/api/v1/workforce/attendance?userId=${employeeUserId}`)
      .set('Authorization', `Bearer ${employeeToken}`)
      .expect(403);
  });

  it('GET /attendance returns 401 when unauthenticated', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/workforce/attendance')
      .expect(401);
  });
});
