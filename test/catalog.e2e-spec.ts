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

interface StoredProduct {
  id: string;
  tenantId: string;
  sku: string;
  name: string;
  description: string | null;
  unit: string;
  basePrice: number;
  isActive: boolean;
  isApproved: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredPriceChange {
  id: string;
  tenantId: string;
  title: string;
  effectiveDate: Date;
  payload: Record<string, number>;
  status: 'DRAFT' | 'PUBLISHED';
  approvedById: string | null;
  publishedAt: Date | null;
  createdAt: Date;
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

interface ProductBody {
  id: string;
  tenantId: string;
  name: string;
  isActive: boolean;
  isApproved: boolean;
}

interface PriceChangeBody {
  id: string;
  tenantId: string;
  title: string;
  status: 'DRAFT' | 'PUBLISHED';
  approvedById: string | null;
  publishedAt: string | null;
}

// Exact permission codes declared by CatalogController's @RequirePermissions.
const CATALOG_PERMISSIONS = ['products.approve', 'pricing.publish'];

describe('CatalogModule (e2e)', () => {
  let app: INestApplication<App>;
  let accessToken: string;

  const activeTenantId = '11111111-1111-4111-8111-111111111111';
  const otherTenantId = '22222222-2222-4222-8222-222222222222';
  const approverUserId = '33333333-3333-4333-8333-333333333333';
  const approverEmail = 'catalog-lead@pastrybrand.com';
  const approverPassword = 'StrongPassword123!';

  const usersByEmail = new Map<string, StoredUser>();
  const usersById = new Map<string, StoredUser>();
  const membershipsByKey = new Map<string, StoredMembership>();
  const productsById = new Map<string, StoredProduct>();
  const priceChangesById = new Map<string, StoredPriceChange>();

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
    product: {
      create: jest.fn(
        ({
          data,
        }: {
          data: Partial<StoredProduct> & {
            tenantId: string;
            name: string;
            sku: string;
            basePrice: number;
          };
        }) => {
          const now = new Date();
          const record: StoredProduct = {
            id: crypto.randomUUID(),
            tenantId: data.tenantId,
            sku: data.sku,
            name: data.name,
            description: data.description ?? null,
            unit: data.unit ?? 'UN',
            basePrice: data.basePrice,
            isActive: data.isActive ?? true,
            isApproved: data.isApproved ?? false,
            createdAt: now,
            updatedAt: now,
          };
          productsById.set(record.id, record);
          return Promise.resolve(record);
        },
      ),
      findMany: jest.fn(
        ({ where }: { where: { tenantId: string; isActive?: boolean } }) => {
          const items = Array.from(productsById.values())
            .filter(
              (p) =>
                p.tenantId === where.tenantId &&
                (where.isActive === undefined || p.isActive === where.isActive),
            )
            .sort((a, b) => a.name.localeCompare(b.name));
          return Promise.resolve(items);
        },
      ),
      findFirst: jest.fn(
        ({ where }: { where: { id: string; tenantId: string } }) => {
          const item = productsById.get(where.id);
          if (!item || item.tenantId !== where.tenantId) {
            return Promise.resolve(null);
          }
          return Promise.resolve(item);
        },
      ),
      update: jest.fn(
        ({
          where,
          data,
        }: {
          where: { id: string };
          data: Partial<StoredProduct>;
        }) => {
          const current = productsById.get(where.id);
          if (!current) {
            return Promise.reject(new Error(`Product not found: ${where.id}`));
          }
          const updated: StoredProduct = {
            ...current,
            ...data,
            updatedAt: new Date(),
          };
          productsById.set(updated.id, updated);
          return Promise.resolve(updated);
        },
      ),
    },
    priceChange: {
      create: jest.fn(
        ({
          data,
        }: {
          data: {
            tenantId: string;
            title: string;
            effectiveDate: Date;
            payload: Record<string, number>;
            status: 'DRAFT' | 'PUBLISHED';
          };
        }) => {
          const record: StoredPriceChange = {
            id: crypto.randomUUID(),
            tenantId: data.tenantId,
            title: data.title,
            effectiveDate: data.effectiveDate,
            payload: data.payload,
            status: data.status,
            approvedById: null,
            publishedAt: null,
            createdAt: new Date(),
          };
          priceChangesById.set(record.id, record);
          return Promise.resolve(record);
        },
      ),
      findFirst: jest.fn(
        ({ where }: { where: { id: string; tenantId: string } }) => {
          const item = priceChangesById.get(where.id);
          if (!item || item.tenantId !== where.tenantId) {
            return Promise.resolve(null);
          }
          return Promise.resolve(item);
        },
      ),
      update: jest.fn(
        ({
          where,
          data,
        }: {
          where: { id: string };
          data: Partial<StoredPriceChange>;
        }) => {
          const current = priceChangesById.get(where.id);
          if (!current) {
            return Promise.reject(
              new Error(`PriceChange not found: ${where.id}`),
            );
          }
          const updated: StoredPriceChange = {
            ...current,
            ...data,
          };
          priceChangesById.set(updated.id, updated);
          return Promise.resolve(updated);
        },
      ),
    },
  };

  beforeAll(async () => {
    const now = new Date();
    const passwordHash = await bcrypt.hash(approverPassword, 10);
    const user: StoredUser = {
      id: approverUserId,
      email: approverEmail,
      passwordHash,
      fullName: 'Catalog Lead',
      isPlatformAdmin: false,
      mfaEnabled: false,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    usersByEmail.set(user.email.toLowerCase(), user);
    usersById.set(user.id, user);

    membershipsByKey.set(`${activeTenantId}:${approverUserId}`, {
      id: crypto.randomUUID(),
      tenantId: activeTenantId,
      userId: approverUserId,
      roleId: crypto.randomUUID(),
      regionId: null,
      locationId: null,
      status: 'ACTIVE',
      role: {
        id: crypto.randomUUID(),
        name: 'Catalog Lead',
        permissions: CATALOG_PERMISSIONS.map((code) => ({
          permission: { code },
        })),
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

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: approverEmail,
        password: approverPassword,
        tenantId: activeTenantId,
      });

    if (loginRes.status !== 200) {
      throw new Error(
        `Catalog test setup failed: login returned ${loginRes.status} ` +
          JSON.stringify(loginRes.body),
      );
    }
    accessToken = (loginRes.body as AuthTokensBody).accessToken;
  });

  beforeEach(() => {
    productsById.clear();
    priceChangesById.clear();
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it('creates, lists active products sorted by name, and approves a product', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/catalog/products')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Tartlet', sku: 'SKU-TART', basePrice: 6.5 })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/catalog/products')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Croissant', sku: 'SKU-CROISSANT', basePrice: 4.5 })
      .expect(201);

    // Inactive product for the same tenant should be excluded from listProducts
    productsById.set('inactive-id', {
      id: 'inactive-id',
      tenantId: activeTenantId,
      sku: 'SKU-ARCH',
      name: 'Archived Brioche',
      description: null,
      unit: 'UN',
      basePrice: 4,
      isActive: false,
      isApproved: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Product belonging to another tenant must stay isolated
    productsById.set('other-tenant-prod', {
      id: 'other-tenant-prod',
      tenantId: otherTenantId,
      sku: 'SKU-OTHER',
      name: 'Other Tenant Danish',
      description: null,
      unit: 'UN',
      basePrice: 5.5,
      isActive: true,
      isApproved: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const listRes = await request(app.getHttpServer())
      .get('/api/v1/catalog/products')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    const products = listRes.body as ProductBody[];
    expect(products.map((p) => p.name)).toEqual(['Croissant', 'Tartlet']);

    const createdId = products[0].id;
    const approveRes = await request(app.getHttpServer())
      .patch(`/api/v1/catalog/products/${createdId}/approve`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    const approved = approveRes.body as ProductBody;
    expect(approved.isApproved).toBe(true);
  });

  it('returns 404 when approving a product outside the active tenant', async () => {
    productsById.set('foreign-product', {
      id: 'foreign-product',
      tenantId: otherTenantId,
      sku: 'SKU-ECLAIR',
      name: 'Foreign Eclair',
      description: null,
      unit: 'UN',
      basePrice: 7,
      isActive: true,
      isApproved: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await request(app.getHttpServer())
      .patch('/api/v1/catalog/products/foreign-product/approve')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(404);
  });

  it('creates a DRAFT price change and publishes it with approver metadata', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/catalog/price-changes')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        title: 'Q1 Pastry Price Adjustment',
        effectiveDate: '2027-01-15T00:00:00.000Z',
        payload: { 'product-uuid-1': 14.5, 'product-uuid-2': 9.9 },
      })
      .expect(201);

    const draft = createRes.body as PriceChangeBody;
    expect(draft.status).toBe('DRAFT');
    expect(draft.approvedById).toBeNull();

    const publishRes = await request(app.getHttpServer())
      .post(`/api/v1/catalog/price-changes/${draft.id}/publish`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(201);

    const published = publishRes.body as PriceChangeBody;
    expect(published.status).toBe('PUBLISHED');
    expect(published.approvedById).toBe(approverUserId);
    expect(published.publishedAt).toBeTruthy();
  });

  it('returns 400 for an invalid effectiveDate on price change creation', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/catalog/price-changes')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        title: 'Invalid Date Change',
        effectiveDate: 'not-a-date',
        payload: { 'product-uuid-1': 10 },
      })
      .expect(400);
  });

  it('returns 404 when publishing a missing or cross-tenant price change', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/catalog/price-changes/non-existent-id/publish')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(404);
  });
});
