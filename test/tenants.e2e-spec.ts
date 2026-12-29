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

interface StoredTenant {
  id: string;
  name: string;
  legalName: string;
  taxId: string;
  slug: string;
  status: string;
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

interface TenantBody {
  id: string;
  name: string;
  legalName: string;
  taxId: string;
  slug: string;
}

interface MembershipBody {
  id: string;
  tenantId: string;
  userId: string;
  roleId: string;
  regionId: string | null;
  locationId: string | null;
  status: string;
}

describe('TenantsModule (e2e)', () => {
  let app: INestApplication<App>;
  let platformAdminToken: string;
  let viewerToken: string;

  const activeTenantId = '11111111-1111-4111-8111-111111111111';

  const platformAdminUserId = '33333333-3333-4333-8333-333333333333';
  const platformAdminEmail = 'platform-admin@pastrybrand.com';
  const platformAdminPassword = 'StrongPassword123!';

  const viewerUserId = '44444444-4444-4444-8444-444444444444';
  const viewerEmail = 'tenant-viewer@pastrybrand.com';
  const viewerPassword = 'StrongPassword123!';

  const baselineTenant: StoredTenant = {
    id: activeTenantId,
    name: 'Active Pastry Tenant',
    legalName: 'Active Pastry Foods Ltda',
    taxId: '11111111111111',
    slug: 'active-pastry',
    status: 'ACTIVE',
    createdAt: new Date('2025-01-01T00:00:00.000Z'),
    updatedAt: new Date('2025-01-01T00:00:00.000Z'),
  };

  const usersByEmail = new Map<string, StoredUser>();
  const usersById = new Map<string, StoredUser>();
  const membershipsByKey = new Map<string, StoredMembership>();
  const tenantsById = new Map<string, StoredTenant>();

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
      upsert: jest.fn(
        ({
          where,
          update,
          create,
        }: {
          where: { tenantId_userId: { tenantId: string; userId: string } };
          update: {
            roleId: string;
            regionId?: string;
            locationId?: string;
            status: 'ACTIVE';
          };
          create: {
            tenantId: string;
            userId: string;
            roleId: string;
            regionId?: string;
            locationId?: string;
            status: 'ACTIVE';
          };
        }) => {
          const key = `${where.tenantId_userId.tenantId}:${where.tenantId_userId.userId}`;
          const existing = membershipsByKey.get(key);

          if (existing) {
            const updated: StoredMembership = {
              ...existing,
              roleId: update.roleId,
              regionId: update.regionId ?? null,
              locationId: update.locationId ?? null,
              status: update.status,
            };
            membershipsByKey.set(key, updated);
            // Prisma's upsert response does not include related records
            return Promise.resolve({
              id: updated.id,
              tenantId: updated.tenantId,
              userId: updated.userId,
              roleId: updated.roleId,
              regionId: updated.regionId,
              locationId: updated.locationId,
              status: updated.status,
            });
          }

          const created: StoredMembership = {
            id: crypto.randomUUID(),
            tenantId: create.tenantId,
            userId: create.userId,
            roleId: create.roleId,
            regionId: create.regionId ?? null,
            locationId: create.locationId ?? null,
            status: create.status,
            role: {
              id: crypto.randomUUID(),
              name: 'Invited Role',
              permissions: [],
            },
          };
          membershipsByKey.set(key, created);
          return Promise.resolve({
            id: created.id,
            tenantId: created.tenantId,
            userId: created.userId,
            roleId: created.roleId,
            regionId: created.regionId,
            locationId: created.locationId,
            status: created.status,
          });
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
    tenant: {
      findUnique: jest.fn(({ where }: { where: { id?: string } }) => {
        if (where.id) {
          return Promise.resolve(tenantsById.get(where.id) ?? null);
        }
        return Promise.resolve(null);
      }),
      findFirst: jest.fn(
        ({
          where,
        }: {
          where?: {
            OR?: Array<{ taxId?: string } | { slug?: string }>;
          };
        }) => {
          const orClauses = where?.OR ?? [];
          for (const tenant of tenantsById.values()) {
            for (const clause of orClauses) {
              if ('taxId' in clause && tenant.taxId === clause.taxId) {
                return Promise.resolve(tenant);
              }
              if ('slug' in clause && tenant.slug === clause.slug) {
                return Promise.resolve(tenant);
              }
            }
          }
          return Promise.resolve(null);
        },
      ),
      create: jest.fn(
        ({
          data,
        }: {
          data: {
            name: string;
            legalName: string;
            taxId: string;
            slug: string;
          };
        }) => {
          const now = new Date();
          const record: StoredTenant = {
            id: crypto.randomUUID(),
            name: data.name,
            legalName: data.legalName,
            taxId: data.taxId,
            slug: data.slug,
            status: 'ACTIVE',
            createdAt: now,
            updatedAt: now,
          };
          tenantsById.set(record.id, record);
          return Promise.resolve(record);
        },
      ),
    },
  };

  beforeAll(async () => {
    const now = new Date();

    // Platform admin: has platform.tenants.manage and users.manage
    const adminHash = await bcrypt.hash(platformAdminPassword, 10);
    const admin: StoredUser = {
      id: platformAdminUserId,
      email: platformAdminEmail,
      passwordHash: adminHash,
      fullName: 'Platform Admin',
      isPlatformAdmin: true,
      mfaEnabled: false,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    usersByEmail.set(admin.email.toLowerCase(), admin);
    usersById.set(admin.id, admin);
    membershipsByKey.set(`${activeTenantId}:${platformAdminUserId}`, {
      id: crypto.randomUUID(),
      tenantId: activeTenantId,
      userId: platformAdminUserId,
      roleId: crypto.randomUUID(),
      regionId: null,
      locationId: null,
      status: 'ACTIVE',
      role: {
        id: crypto.randomUUID(),
        name: 'Platform Admin',
        permissions: [
          { permission: { code: 'platform.tenants.manage' } },
          { permission: { code: 'users.manage' } },
        ],
      },
    });

    // Viewer: authenticated member WITHOUT the tenant-management permissions
    const viewerHash = await bcrypt.hash(viewerPassword, 10);
    const viewer: StoredUser = {
      id: viewerUserId,
      email: viewerEmail,
      passwordHash: viewerHash,
      fullName: 'Tenant Viewer',
      isPlatformAdmin: false,
      mfaEnabled: false,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    usersByEmail.set(viewer.email.toLowerCase(), viewer);
    usersById.set(viewer.id, viewer);
    membershipsByKey.set(`${activeTenantId}:${viewerUserId}`, {
      id: crypto.randomUUID(),
      tenantId: activeTenantId,
      userId: viewerUserId,
      roleId: crypto.randomUUID(),
      regionId: null,
      locationId: null,
      status: 'ACTIVE',
      role: {
        id: crypto.randomUUID(),
        name: 'Tenant Viewer',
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

    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: platformAdminEmail,
        password: platformAdminPassword,
        tenantId: activeTenantId,
      });
    if (adminLogin.status !== 200) {
      throw new Error(
        `Tenants test setup failed: admin login returned ${adminLogin.status} ` +
          JSON.stringify(adminLogin.body),
      );
    }
    platformAdminToken = (adminLogin.body as AuthTokensBody).accessToken;

    const viewerLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: viewerEmail,
        password: viewerPassword,
        tenantId: activeTenantId,
      });
    if (viewerLogin.status !== 200) {
      throw new Error(
        `Tenants test setup failed: viewer login returned ${viewerLogin.status} ` +
          JSON.stringify(viewerLogin.body),
      );
    }
    viewerToken = (viewerLogin.body as AuthTokensBody).accessToken;
  });

  beforeEach(() => {
    tenantsById.clear();
    tenantsById.set(activeTenantId, { ...baselineTenant });
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  // -------------------------------------------------------------------------
  // POST /api/v1/tenants
  // -------------------------------------------------------------------------

  it('POST /tenants creates a new tenant with valid fields', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/tenants')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({
        name: 'Sweet Cart Franchising',
        legalName: 'Sweet Cart Foods Ltda',
        taxId: '99999999999999',
        slug: 'sweet-cart',
      })
      .expect(201);

    const body = res.body as TenantBody;
    expect(body.id).toBeDefined();
    expect(body.name).toBe('Sweet Cart Franchising');
    expect(body.legalName).toBe('Sweet Cart Foods Ltda');
    expect(body.taxId).toBe('99999999999999');
    expect(body.slug).toBe('sweet-cart');
    expect(tenantsById.size).toBe(2);
  });

  it('POST /tenants returns 409 when taxId already exists', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/tenants')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({
        name: 'Duplicate Tax Tenant',
        legalName: 'Duplicate Tax Ltda',
        taxId: baselineTenant.taxId,
        slug: 'different-slug',
      })
      .expect(409);
  });

  it('POST /tenants returns 409 when slug already exists', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/tenants')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({
        name: 'Duplicate Slug Tenant',
        legalName: 'Duplicate Slug Ltda',
        taxId: '88888888888888',
        slug: baselineTenant.slug,
      })
      .expect(409);
  });

  it('POST /tenants rejects missing required fields', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/tenants')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({ legalName: 'No Name', taxId: '123', slug: 'no-name' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/tenants')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({ name: 'No Legal Name', taxId: '123', slug: 'no-legal' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/tenants')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({ name: 'No Tax', legalName: 'No Tax Ltda', slug: 'no-tax' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/tenants')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({ name: 'No Slug', legalName: 'No Slug Ltda', taxId: '123' })
      .expect(400);
  });

  it('POST /tenants rejects unknown properties (forbidNonWhitelisted)', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/tenants')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({
        name: 'Sneaky Tenant',
        legalName: 'Sneaky Ltda',
        taxId: '77777777777777',
        slug: 'sneaky',
        status: 'ACTIVE', // not in DTO
      })
      .expect(400);
  });

  it('POST /tenants returns 403 when the user lacks platform.tenants.manage', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/tenants')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({
        name: 'Forbidden Tenant',
        legalName: 'Forbidden Ltda',
        taxId: '66666666666666',
        slug: 'forbidden',
      })
      .expect(403);
  });

  it('POST /tenants returns 401 when unauthenticated', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/tenants')
      .send({
        name: 'No Auth Tenant',
        legalName: 'No Auth Ltda',
        taxId: '55555555555555',
        slug: 'no-auth',
      })
      .expect(401);
  });

  // -------------------------------------------------------------------------
  // GET /api/v1/tenants/current
  // -------------------------------------------------------------------------

  it('GET /tenants/current returns the tenant matching the JWT tenantId', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/tenants/current')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .expect(200);

    const body = res.body as TenantBody;
    expect(body.id).toBe(activeTenantId);
    expect(body.name).toBe(baselineTenant.name);
    expect(body.slug).toBe(baselineTenant.slug);
  });

  it('GET /tenants/current returns 404 when the tenant does not exist', async () => {
    // Remove the tenant from the DB while keeping auth intact.
    // JWT validation only needs user + membership, not the tenant record.
    tenantsById.clear();

    await request(app.getHttpServer())
      .get('/api/v1/tenants/current')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .expect(404);
  });

  it('GET /tenants/current succeeds for an authenticated user without platform.tenants.manage', async () => {
    // The route has no @RequirePermissions — only auth is required
    const res = await request(app.getHttpServer())
      .get('/api/v1/tenants/current')
      .set('Authorization', `Bearer ${viewerToken}`)
      .expect(200);

    const body = res.body as TenantBody;
    expect(body.id).toBe(activeTenantId);
  });

  it('GET /tenants/current returns 401 when unauthenticated', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/tenants/current')
      .expect(401);
  });

  // -------------------------------------------------------------------------
  // POST /api/v1/tenants/current/members
  // -------------------------------------------------------------------------

  it('POST /tenants/current/members creates a membership with only required fields', async () => {
    const userId = crypto.randomUUID();
    const roleId = crypto.randomUUID();

    const res = await request(app.getHttpServer())
      .post('/api/v1/tenants/current/members')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({ userId, roleId })
      .expect(201);

    const body = res.body as MembershipBody;
    expect(body.id).toBeDefined();
    expect(body.tenantId).toBe(activeTenantId);
    expect(body.userId).toBe(userId);
    expect(body.roleId).toBe(roleId);
    expect(body.regionId).toBeNull();
    expect(body.locationId).toBeNull();
    expect(body.status).toBe('ACTIVE');
  });

  it('POST /tenants/current/members persists optional regionId and locationId', async () => {
    const userId = crypto.randomUUID();
    const roleId = crypto.randomUUID();
    const regionId = crypto.randomUUID();
    const locationId = crypto.randomUUID();

    const res = await request(app.getHttpServer())
      .post('/api/v1/tenants/current/members')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({ userId, roleId, regionId, locationId })
      .expect(201);

    const body = res.body as MembershipBody;
    expect(body.regionId).toBe(regionId);
    expect(body.locationId).toBe(locationId);
    expect(body.status).toBe('ACTIVE');
  });

  it('POST /tenants/current/members upserts: creates on first invite, updates on second', async () => {
    const userId = crypto.randomUUID();
    const roleId1 = crypto.randomUUID();
    const roleId2 = crypto.randomUUID();

    // First invite — creates the membership
    const first = await request(app.getHttpServer())
      .post('/api/v1/tenants/current/members')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({ userId, roleId: roleId1 })
      .expect(201);
    const firstBody = first.body as MembershipBody;
    expect(firstBody.roleId).toBe(roleId1);
    expect(firstBody.userId).toBe(userId);

    // Second invite for the same user — updates the existing membership
    const second = await request(app.getHttpServer())
      .post('/api/v1/tenants/current/members')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({ userId, roleId: roleId2 })
      .expect(201);
    const secondBody = second.body as MembershipBody;
    expect(secondBody.id).toBe(firstBody.id);
    expect(secondBody.roleId).toBe(roleId2);
    expect(secondBody.status).toBe('ACTIVE');
  });

  it('POST /tenants/current/members rejects missing required fields', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/tenants/current/members')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({ roleId: crypto.randomUUID() })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/tenants/current/members')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({ userId: crypto.randomUUID() })
      .expect(400);
  });

  it('POST /tenants/current/members rejects non-UUID identifiers', async () => {
    const userId = crypto.randomUUID();
    const roleId = crypto.randomUUID();

    // Invalid userId
    await request(app.getHttpServer())
      .post('/api/v1/tenants/current/members')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({ userId: 'not-a-uuid', roleId })
      .expect(400);

    // Invalid roleId
    await request(app.getHttpServer())
      .post('/api/v1/tenants/current/members')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({ userId, roleId: 'not-a-uuid' })
      .expect(400);

    // Invalid regionId
    await request(app.getHttpServer())
      .post('/api/v1/tenants/current/members')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({ userId, roleId, regionId: 'not-a-uuid' })
      .expect(400);

    // Invalid locationId
    await request(app.getHttpServer())
      .post('/api/v1/tenants/current/members')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({ userId, roleId, locationId: 'not-a-uuid' })
      .expect(400);
  });

  it('POST /tenants/current/members rejects unknown properties (forbidNonWhitelisted)', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/tenants/current/members')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({
        userId: crypto.randomUUID(),
        roleId: crypto.randomUUID(),
        status: 'ACTIVE', // not in DTO — service forces ACTIVE
      })
      .expect(400);
  });

  it('POST /tenants/current/members returns 403 when the user lacks users.manage', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/tenants/current/members')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({
        userId: crypto.randomUUID(),
        roleId: crypto.randomUUID(),
      })
      .expect(403);
  });

  it('POST /tenants/current/members returns 401 when unauthenticated', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/tenants/current/members')
      .send({
        userId: crypto.randomUUID(),
        roleId: crypto.randomUUID(),
      })
      .expect(401);
  });
});
