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

interface StoredLocation {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  type: string;
  regionId: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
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

interface LocationBody {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  type?: string;
  regionId?: string | null;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  isActive: boolean;
}

interface LocationListBody {
  items: LocationBody[];
  total: number;
  page: number;
  limit: number;
}

describe('LocationsModule (e2e)', () => {
  let app: INestApplication<App>;
  let managerToken: string;
  let viewerToken: string;

  const activeTenantId = '11111111-1111-4111-8111-111111111111';
  const otherTenantId = '22222222-2222-4222-8222-222222222222';

  const managerUserId = '33333333-3333-4333-8333-333333333333';
  const managerEmail = 'locations-manager@pastrybrand.com';
  const managerPassword = 'StrongPassword123!';

  const viewerUserId = '44444444-4444-4444-8444-444444444444';
  const viewerEmail = 'catalog-viewer@pastrybrand.com';
  const viewerPassword = 'StrongPassword123!';

  const validRegionId = '55555555-5555-4555-8555-555555555555';

  const usersByEmail = new Map<string, StoredUser>();
  const usersById = new Map<string, StoredUser>();
  const membershipsByKey = new Map<string, StoredMembership>();
  const locationsById = new Map<string, StoredLocation>();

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
    location: {
      create: jest.fn(
        ({
          data,
        }: {
          data: Partial<StoredLocation> & {
            tenantId: string;
            name: string;
            code: string;
          };
        }) => {
          const now = new Date();
          const record: StoredLocation = {
            id: crypto.randomUUID(),
            tenantId: data.tenantId,
            name: data.name,
            code: data.code,
            type: data.type ?? 'CART',
            regionId: data.regionId ?? null,
            address: data.address ?? null,
            latitude: data.latitude ?? null,
            longitude: data.longitude ?? null,
            isActive: data.isActive ?? true,
            createdAt: now,
            updatedAt: now,
          };
          locationsById.set(record.id, record);
          return Promise.resolve(record);
        },
      ),
      findMany: jest.fn(
        ({
          where,
          skip,
          take,
          orderBy,
        }: {
          where: { tenantId: string };
          skip?: number;
          take?: number;
          orderBy?: { createdAt?: 'asc' | 'desc' };
        }) => {
          let items = Array.from(locationsById.values()).filter(
            (l) => l.tenantId === where.tenantId,
          );
          const dir = orderBy?.createdAt === 'asc' ? 1 : -1;
          items.sort(
            (a, b) => dir * (a.createdAt.getTime() - b.createdAt.getTime()),
          );
          const start = typeof skip === 'number' ? skip : 0;
          items = items.slice(start);
          if (typeof take === 'number') {
            items = items.slice(0, take);
          }
          return Promise.resolve(items);
        },
      ),
      count: jest.fn(({ where }: { where: { tenantId: string } }) => {
        const total = Array.from(locationsById.values()).filter(
          (l) => l.tenantId === where.tenantId,
        ).length;
        return Promise.resolve(total);
      }),
      findFirst: jest.fn(
        ({ where }: { where: { id: string; tenantId: string } }) => {
          const item = locationsById.get(where.id);
          if (!item || item.tenantId !== where.tenantId) {
            return Promise.resolve(null);
          }
          return Promise.resolve(item);
        },
      ),
    },
  };

  beforeAll(async () => {
    const now = new Date();

    // Manager: has locations.manage
    const managerHash = await bcrypt.hash(managerPassword, 10);
    const manager: StoredUser = {
      id: managerUserId,
      email: managerEmail,
      passwordHash: managerHash,
      fullName: 'Locations Manager',
      isPlatformAdmin: false,
      mfaEnabled: false,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    usersByEmail.set(manager.email.toLowerCase(), manager);
    usersById.set(manager.id, manager);
    membershipsByKey.set(`${activeTenantId}:${managerUserId}`, {
      id: crypto.randomUUID(),
      tenantId: activeTenantId,
      userId: managerUserId,
      roleId: crypto.randomUUID(),
      regionId: null,
      locationId: null,
      status: 'ACTIVE',
      role: {
        id: crypto.randomUUID(),
        name: 'Locations Manager',
        permissions: [{ permission: { code: 'locations.manage' } }],
      },
    });

    // Viewer: authenticated member WITHOUT locations.manage
    const viewerHash = await bcrypt.hash(viewerPassword, 10);
    const viewer: StoredUser = {
      id: viewerUserId,
      email: viewerEmail,
      passwordHash: viewerHash,
      fullName: 'Catalog Viewer',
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
        name: 'Catalog Viewer',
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

    const managerLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: managerEmail,
        password: managerPassword,
        tenantId: activeTenantId,
      });
    if (managerLogin.status !== 200) {
      throw new Error(
        `Locations test setup failed: manager login returned ${managerLogin.status} ` +
          JSON.stringify(managerLogin.body),
      );
    }
    managerToken = (managerLogin.body as AuthTokensBody).accessToken;

    const viewerLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: viewerEmail,
        password: viewerPassword,
        tenantId: activeTenantId,
      });
    if (viewerLogin.status !== 200) {
      throw new Error(
        `Locations test setup failed: viewer login returned ${viewerLogin.status} ` +
          JSON.stringify(viewerLogin.body),
      );
    }
    viewerToken = (viewerLogin.body as AuthTokensBody).accessToken;
  });

  beforeEach(() => {
    locationsById.clear();
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it('POST /locations creates a location with only the required fields', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/locations')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ name: 'Downtown Cart', code: 'CART-DT-01' })
      .expect(201);

    const body = res.body as LocationBody;
    expect(body.name).toBe('Downtown Cart');
    expect(body.code).toBe('CART-DT-01');
    expect(body.tenantId).toBe(activeTenantId);
    expect(body.id).toBeDefined();
    expect(locationsById.size).toBe(1);
  });

  it('POST /locations creates a location with all optional fields', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/locations')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Airport Kiosk',
        code: 'CART-AIR-02',
        type: 'KIOSK',
        regionId: validRegionId,
        address: '123 Airport Blvd',
        latitude: -23.4356,
        longitude: -46.4731,
      })
      .expect(201);

    const body = res.body as LocationBody;
    expect(body.type).toBe('KIOSK');
    expect(body.regionId).toBe(validRegionId);
    expect(body.address).toBe('123 Airport Blvd');
    expect(body.latitude).toBe(-23.4356);
    expect(body.longitude).toBe(-46.4731);
  });

  it('POST /locations rejects invalid payloads (missing required fields)', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/locations')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ name: 'Missing code' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/locations')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ code: 'MISSING-NAME' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/locations')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({})
      .expect(400);
  });

  it('POST /locations rejects an invalid regionId (not a UUID)', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/locations')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Bad Region',
        code: 'CART-BAD-REGION',
        regionId: 'not-a-uuid',
      })
      .expect(400);
  });

  it('POST /locations rejects unknown properties (forbidNonWhitelisted)', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/locations')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Sneaky Cart',
        code: 'CART-SNEAK',
        isActive: false, // not in CreateLocationDto
      })
      .expect(400);
  });

  it('GET /locations lists only active tenant locations with pagination metadata', async () => {
    // Seed three locations for the active tenant with distinct timestamps
    const t1 = new Date(Date.now() - 3000);
    const t2 = new Date(Date.now() - 2000);
    const t3 = new Date(Date.now() - 1000);
    locationsById.set('loc-1', {
      id: 'loc-1',
      tenantId: activeTenantId,
      name: 'Alpha Cart',
      code: 'CART-A',
      type: 'CART',
      regionId: null,
      address: null,
      latitude: null,
      longitude: null,
      isActive: true,
      createdAt: t1,
      updatedAt: t1,
    });
    locationsById.set('loc-2', {
      id: 'loc-2',
      tenantId: activeTenantId,
      name: 'Beta Cart',
      code: 'CART-B',
      type: 'CART',
      regionId: null,
      address: null,
      latitude: null,
      longitude: null,
      isActive: true,
      createdAt: t2,
      updatedAt: t2,
    });
    locationsById.set('loc-3', {
      id: 'loc-3',
      tenantId: activeTenantId,
      name: 'Gamma Cart',
      code: 'CART-C',
      type: 'CART',
      regionId: null,
      address: null,
      latitude: null,
      longitude: null,
      isActive: true,
      createdAt: t3,
      updatedAt: t3,
    });
    // Other tenant - must never appear
    locationsById.set('other-loc', {
      id: 'other-loc',
      tenantId: otherTenantId,
      name: 'Foreign Cart',
      code: 'CART-FOREIGN',
      type: 'CART',
      regionId: null,
      address: null,
      latitude: null,
      longitude: null,
      isActive: true,
      createdAt: new Date(Date.now() - 5000),
      updatedAt: new Date(Date.now() - 5000),
    });

    // page 1, limit 2: expect the two most recent active-tenant locations
    const firstPage = await request(app.getHttpServer())
      .get('/api/v1/locations?page=1&limit=2')
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(200);

    const firstBody = firstPage.body as LocationListBody;
    expect(firstBody.total).toBe(3);
    expect(firstBody.page).toBe(1);
    expect(firstBody.limit).toBe(2);
    expect(firstBody.items).toHaveLength(2);
    expect(firstBody.items.map((l) => l.id)).toEqual(['loc-3', 'loc-2']);
    expect(firstBody.items.some((l) => l.tenantId === otherTenantId)).toBe(
      false,
    );

    // page 2, limit 2: expect the remaining one
    const secondPage = await request(app.getHttpServer())
      .get('/api/v1/locations?page=2&limit=2')
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(200);

    const secondBody = secondPage.body as LocationListBody;
    expect(secondBody.total).toBe(3);
    expect(secondBody.page).toBe(2);
    expect(secondBody.limit).toBe(2);
    expect(secondBody.items).toHaveLength(1);
    expect(secondBody.items[0].id).toBe('loc-1');
  });

  it('GET /locations/:id returns the location for the active tenant', async () => {
    locationsById.set('loc-detail', {
      id: 'loc-detail',
      tenantId: activeTenantId,
      name: 'Detail Cart',
      code: 'CART-DETAIL',
      type: 'CART',
      regionId: validRegionId,
      address: 'Some Street 1',
      latitude: -1.234,
      longitude: -2.345,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const res = await request(app.getHttpServer())
      .get('/api/v1/locations/loc-detail')
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(200);

    const body = res.body as LocationBody;
    expect(body.id).toBe('loc-detail');
    expect(body.name).toBe('Detail Cart');
    expect(body.code).toBe('CART-DETAIL');
  });

  it('GET /locations/:id returns 404 for a nonexistent id', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/locations/does-not-exist')
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(404);
  });

  it('GET /locations/:id returns 404 for a location owned by another tenant', async () => {
    locationsById.set('foreign-loc', {
      id: 'foreign-loc',
      tenantId: otherTenantId,
      name: 'Foreign Cart',
      code: 'CART-FOREIGN',
      type: 'CART',
      regionId: null,
      address: null,
      latitude: null,
      longitude: null,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await request(app.getHttpServer())
      .get('/api/v1/locations/foreign-loc')
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(404);
  });

  it('POST /locations returns 403 when the authenticated user lacks locations.manage', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/locations')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ name: 'Unauthorized Cart', code: 'CART-401' })
      .expect(403);
  });

  it('GET /locations succeeds for an authenticated user without locations.manage', async () => {
    // The list route has no @RequirePermissions; only authentication is required
    const res = await request(app.getHttpServer())
      .get('/api/v1/locations')
      .set('Authorization', `Bearer ${viewerToken}`)
      .expect(200);

    const body = res.body as LocationListBody;
    expect(Array.isArray(body.items)).toBe(true);
    expect(typeof body.total).toBe('number');
  });

  it('POST /locations returns 401 when unauthenticated', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/locations')
      .send({ name: 'No Auth Cart', code: 'CART-NOAUTH' })
      .expect(401);
  });

  it('GET /locations returns 401 when unauthenticated', async () => {
    await request(app.getHttpServer()).get('/api/v1/locations').expect(401);
  });
});
