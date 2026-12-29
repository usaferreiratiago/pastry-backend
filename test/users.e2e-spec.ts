import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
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

interface AuthTokensBody {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

// Shape returned by findById (the select-based projection).
interface ProjectedMembership {
  id: string;
  tenantId: string;
  status: string;
  roleId: string;
  regionId: string | null;
  locationId: string | null;
}

interface ProjectedUser {
  id: string;
  email: string;
  fullName: string;
  isPlatformAdmin: boolean;
  mfaEnabled: boolean;
  isActive: boolean;
  createdAt: string;
  memberships: ProjectedMembership[];
}

describe('UsersModule (e2e)', () => {
  let app: INestApplication<App>;
  let adminToken: string;
  let regularToken: string;

  const activeTenantId = '11111111-1111-4111-8111-111111111111';
  const otherTenantId = '22222222-2222-4222-8222-222222222222';

  const adminUserId = '33333333-3333-4333-8333-333333333333';
  const adminEmail = 'users-admin@pastrybrand.com';
  const adminPassword = 'StrongPassword123!';

  const regularUserId = '44444444-4444-4444-8444-444444444444';
  const regularEmail = 'users-regular@pastrybrand.com';
  const regularPassword = 'StrongPassword123!';

  const targetUserId = '55555555-5555-4555-8555-555555555555';
  const targetEmail = 'target-user@pastrybrand.com';

  const usersByEmail = new Map<string, StoredUser>();
  const usersById = new Map<string, StoredUser>();
  const membershipsByKey = new Map<string, StoredMembership>();

  const prismaMock = {
    $connect: jest.fn().mockResolvedValue(undefined),
    $disconnect: jest.fn().mockResolvedValue(undefined),
    $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
    user: {
      findUnique: jest.fn(
        ({
          where,
          select,
        }: {
          where: { id?: string; email?: string };
          select?: Record<string, unknown>;
        }) => {
          let record: StoredUser | null = null;
          if (where.email) {
            record = usersByEmail.get(where.email.toLowerCase()) ?? null;
          } else if (where.id) {
            record = usersById.get(where.id) ?? null;
          }
          if (!record) {
            return Promise.resolve(null);
          }

          // JWT validation path: no `select` — return the full record so
          // JwtStrategy.validate can read `passwordHash` / `isActive`.
          if (!select) {
            return Promise.resolve(record);
          }

          // findById path: project the fields declared by the select.
          const projected: Record<string, unknown> = {};
          for (const [key, value] of Object.entries(select)) {
            if (key === 'memberships' && value && typeof value === 'object') {
              const nestedSelect =
                (value as { select?: Record<string, unknown> }).select ?? {};
              const memberships = Array.from(membershipsByKey.values()).filter(
                (m) => m.userId === record.id,
              );
              projected.memberships = memberships.map((m) => {
                const mProjected: Record<string, unknown> = {};
                for (const [mKey, mValue] of Object.entries(nestedSelect)) {
                  if (mValue === true && mKey in m) {
                    mProjected[mKey] = (
                      m as unknown as Record<string, unknown>
                    )[mKey];
                  }
                }
                return mProjected;
              });
            } else if (value === true && key in record) {
              projected[key] = (record as unknown as Record<string, unknown>)[
                key
              ];
            }
          }
          return Promise.resolve(projected);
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
  };

  beforeAll(async () => {
    const now = new Date();

    // Admin: membership role grants users.manage
    const adminHash = await bcrypt.hash(adminPassword, 10);
    const admin: StoredUser = {
      id: adminUserId,
      email: adminEmail,
      passwordHash: adminHash,
      fullName: 'Users Admin',
      isPlatformAdmin: false,
      mfaEnabled: false,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    usersByEmail.set(admin.email.toLowerCase(), admin);
    usersById.set(admin.id, admin);
    membershipsByKey.set(`${activeTenantId}:${adminUserId}`, {
      id: crypto.randomUUID(),
      tenantId: activeTenantId,
      userId: adminUserId,
      roleId: crypto.randomUUID(),
      regionId: null,
      locationId: null,
      status: 'ACTIVE',
      role: {
        id: crypto.randomUUID(),
        name: 'Users Admin',
        permissions: [{ permission: { code: 'users.manage' } }],
      },
    });

    // Regular: authenticated but no users.manage
    const regularHash = await bcrypt.hash(regularPassword, 10);
    const regular: StoredUser = {
      id: regularUserId,
      email: regularEmail,
      passwordHash: regularHash,
      fullName: 'Users Regular',
      isPlatformAdmin: false,
      mfaEnabled: false,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    usersByEmail.set(regular.email.toLowerCase(), regular);
    usersById.set(regular.id, regular);
    membershipsByKey.set(`${activeTenantId}:${regularUserId}`, {
      id: crypto.randomUUID(),
      tenantId: activeTenantId,
      userId: regularUserId,
      roleId: crypto.randomUUID(),
      regionId: null,
      locationId: null,
      status: 'ACTIVE',
      role: {
        id: crypto.randomUUID(),
        name: 'Users Regular',
        permissions: [{ permission: { code: 'catalog.read' } }],
      },
    });

    // Target: never authenticates — only looked up via /users/:id.
    // isActive is FALSE to test that the field is projected faithfully.
    // Has TWO memberships (active + suspended) to test the memberships
    // projection returns every row belonging to the user.
    const target: StoredUser = {
      id: targetUserId,
      email: targetEmail,
      passwordHash: await bcrypt.hash('TargetPassword123!', 10),
      fullName: 'Target User',
      isPlatformAdmin: false,
      mfaEnabled: true,
      isActive: false,
      createdAt: new Date('2025-02-01T12:00:00.000Z'),
      updatedAt: new Date('2025-03-01T12:00:00.000Z'),
    };
    usersByEmail.set(target.email.toLowerCase(), target);
    usersById.set(target.id, target);

    membershipsByKey.set(`${activeTenantId}:${targetUserId}`, {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      tenantId: activeTenantId,
      userId: targetUserId,
      roleId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      regionId: null,
      locationId: null,
      status: 'ACTIVE',
      role: {
        id: crypto.randomUUID(),
        name: 'Target Role (active)',
        permissions: [],
      },
    });
    membershipsByKey.set(`${otherTenantId}:${targetUserId}`, {
      id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      tenantId: otherTenantId,
      userId: targetUserId,
      roleId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      regionId: null,
      locationId: null,
      status: 'SUSPENDED',
      role: {
        id: crypto.randomUUID(),
        name: 'Target Role (suspended)',
        permissions: [],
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

    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: adminEmail,
        password: adminPassword,
        tenantId: activeTenantId,
      });
    if (adminLogin.status !== 200) {
      throw new Error(
        `Users test setup failed: admin login returned ${adminLogin.status} ` +
          JSON.stringify(adminLogin.body),
      );
    }
    adminToken = (adminLogin.body as AuthTokensBody).accessToken;

    const regularLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: regularEmail,
        password: regularPassword,
        tenantId: activeTenantId,
      });
    if (regularLogin.status !== 200) {
      throw new Error(
        `Users test setup failed: regular login returned ${regularLogin.status} ` +
          JSON.stringify(regularLogin.body),
      );
    }
    regularToken = (regularLogin.body as AuthTokensBody).accessToken;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  // -------------------------------------------------------------------------
  // GET /api/v1/users/me
  // -------------------------------------------------------------------------

  it('GET /users/me returns the authenticated admin user profile', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const body = res.body as ProjectedUser;
    expect(body.id).toBe(adminUserId);
    expect(body.email).toBe(adminEmail);
    expect(body.fullName).toBe('Users Admin');
    expect(body.isPlatformAdmin).toBe(false);
    expect(body.mfaEnabled).toBe(false);
    expect(body.isActive).toBe(true);
  });

  it('GET /users/me works for a user WITHOUT users.manage (self-service)', async () => {
    // /users/me has no @RequirePermissions — any authenticated user can call it
    const res = await request(app.getHttpServer())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${regularToken}`)
      .expect(200);

    const body = res.body as ProjectedUser;
    expect(body.id).toBe(regularUserId);
    expect(body.email).toBe(regularEmail);
    expect(body.fullName).toBe('Users Regular');
  });

  it('GET /users/me includes the memberships projection for the caller', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const body = res.body as ProjectedUser;
    expect(Array.isArray(body.memberships)).toBe(true);
    expect(body.memberships).toHaveLength(1);
    const m = body.memberships[0];
    expect(m.tenantId).toBe(activeTenantId);
    expect(m.status).toBe('ACTIVE');
    expect(typeof m.id).toBe('string');
    expect(typeof m.roleId).toBe('string');
    expect(m.regionId).toBeNull();
    expect(m.locationId).toBeNull();
  });

  it('GET /users/me does not leak passwordHash', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body).not.toHaveProperty('passwordHash');
  });

  it('GET /users/me does not include updatedAt (findById select omits it)', async () => {
    // Documents the service contract: UsersService.findById uses a `select`
    // that includes `createdAt` but not `updatedAt`, despite UserResponseDto
    // declaring `updatedAt`. If the select is ever extended, this test fails
    // and forces the contract to be revisited.
    const res = await request(app.getHttpServer())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body).not.toHaveProperty('updatedAt');
  });

  it('GET /users/me returns 401 when unauthenticated', async () => {
    await request(app.getHttpServer()).get('/api/v1/users/me').expect(401);
  });

  // -------------------------------------------------------------------------
  // GET /api/v1/users/:id
  // -------------------------------------------------------------------------

  it('GET /users/:id allows an admin (users.manage) to fetch any user', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/users/${targetUserId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const body = res.body as ProjectedUser;
    expect(body.id).toBe(targetUserId);
    expect(body.email).toBe(targetEmail);
    expect(body.fullName).toBe('Target User');
    expect(body.isPlatformAdmin).toBe(false);
    expect(body.mfaEnabled).toBe(true);
  });

  it('GET /users/:id projects isActive faithfully (target is inactive)', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/users/${targetUserId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const body = res.body as ProjectedUser;
    expect(body.isActive).toBe(false);
  });

  it('GET /users/:id returns every membership belonging to the target', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/users/${targetUserId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const body = res.body as ProjectedUser;
    expect(body.memberships).toHaveLength(2);

    const byTenant = new Map(body.memberships.map((m) => [m.tenantId, m]));
    const active = byTenant.get(activeTenantId);
    const suspended = byTenant.get(otherTenantId);

    expect(active).toBeDefined();
    expect(active?.status).toBe('ACTIVE');
    expect(suspended).toBeDefined();
    expect(suspended?.status).toBe('SUSPENDED');

    // Projection keeps only the fields declared in the nested select
    for (const m of body.memberships) {
      expect(Object.keys(m).sort()).toEqual(
        ['id', 'locationId', 'regionId', 'roleId', 'status', 'tenantId'].sort(),
      );
    }
  });

  it('GET /users/:id does not leak passwordHash', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/users/${targetUserId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body).not.toHaveProperty('passwordHash');
  });

  it('GET /users/:id does not include updatedAt (findById select omits it)', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/users/${targetUserId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body).not.toHaveProperty('updatedAt');
  });

  it('GET /users/:id allows an admin to fetch their own profile', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/users/${adminUserId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const body = res.body as ProjectedUser;
    expect(body.id).toBe(adminUserId);
    expect(body.email).toBe(adminEmail);
  });

  it('GET /users/:id returns 404 for a nonexistent user', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/users/99999999-9999-4999-8999-999999999999')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);
  });

  it('GET /users/:id returns 403 when the user lacks users.manage', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/users/${targetUserId}`)
      .set('Authorization', `Bearer ${regularToken}`)
      .expect(403);
  });

  it('GET /users/:id returns 401 when unauthenticated', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/users/${targetUserId}`)
      .expect(401);
  });
});
