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

interface StoredCatalogItem {
  id: string;
  name: string;
  isAvailable: boolean;
}

interface StoredSupplier {
  id: string;
  legalName: string;
  taxId: string;
  contactEmail: string;
  catalogItems: StoredCatalogItem[];
  createdAt: Date;
  updatedAt: Date;
}

interface StoredPurchaseOrderItem {
  catalogItemId?: string;
  name: string;
  quantity: number;
  unitPrice: number;
}

interface StoredPurchaseOrder {
  id: string;
  tenantId: string;
  locationId: string;
  supplierId: string;
  total: number;
  items: StoredPurchaseOrderItem[];
  createdAt: Date;
  updatedAt: Date;
}

interface AuthTokensBody {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

interface SupplierBody {
  id: string;
  legalName: string;
  taxId: string;
  contactEmail: string;
}

interface SupplierWithCatalogBody extends SupplierBody {
  catalogItems: Array<{ id: string; name: string; isAvailable: boolean }>;
}

interface PurchaseOrderBody {
  id: string;
  tenantId: string;
  locationId: string;
  supplierId: string;
  total: number;
  items: StoredPurchaseOrderItem[];
}

interface PurchaseOrderWithSupplierBody extends PurchaseOrderBody {
  supplier: SupplierBody;
}

describe('SuppliersModule (e2e)', () => {
  let app: INestApplication<App>;
  let managerToken: string;
  let viewerToken: string;

  const activeTenantId = '11111111-1111-4111-8111-111111111111';
  const otherTenantId = '22222222-2222-4222-8222-222222222222';

  const managerUserId = '33333333-3333-4333-8333-333333333333';
  const managerEmail = 'procurement-manager@pastrybrand.com';
  const managerPassword = 'StrongPassword123!';

  const viewerUserId = '44444444-4444-4444-8444-444444444444';
  const viewerEmail = 'procurement-viewer@pastrybrand.com';
  const viewerPassword = 'StrongPassword123!';

  const validLocationId = '55555555-5555-4555-8555-555555555555';
  const validSupplierId = '66666666-6666-4666-8666-666666666666';
  const validCatalogItemId = '77777777-7777-4777-8777-777777777777';

  const usersByEmail = new Map<string, StoredUser>();
  const usersById = new Map<string, StoredUser>();
  const membershipsByKey = new Map<string, StoredMembership>();
  const suppliersById = new Map<string, StoredSupplier>();
  const purchaseOrdersById = new Map<string, StoredPurchaseOrder>();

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
    supplier: {
      create: jest.fn(
        ({
          data,
        }: {
          data: {
            legalName: string;
            taxId: string;
            contactEmail: string;
          };
        }) => {
          const now = new Date();
          const record: StoredSupplier = {
            id: crypto.randomUUID(),
            legalName: data.legalName,
            taxId: data.taxId,
            contactEmail: data.contactEmail,
            catalogItems: [],
            createdAt: now,
            updatedAt: now,
          };
          suppliersById.set(record.id, record);
          // Mirrors Prisma's `supplier.create({ data })` without include:
          // the response has only the scalar fields (no catalogItems).
          return Promise.resolve({
            id: record.id,
            legalName: record.legalName,
            taxId: record.taxId,
            contactEmail: record.contactEmail,
            createdAt: record.createdAt,
            updatedAt: record.updatedAt,
          });
        },
      ),
      findMany: jest.fn(
        ({
          include,
        }: {
          include?: {
            catalogItems?: { where?: { isAvailable?: boolean } };
          };
        } = {}) => {
          const catalogWhere = include?.catalogItems?.where;
          const items = Array.from(suppliersById.values()).map((s) => ({
            id: s.id,
            legalName: s.legalName,
            taxId: s.taxId,
            contactEmail: s.contactEmail,
            createdAt: s.createdAt,
            updatedAt: s.updatedAt,
            catalogItems: s.catalogItems.filter((ci) => {
              if (catalogWhere?.isAvailable === undefined) return true;
              return ci.isAvailable === catalogWhere.isAvailable;
            }),
          }));
          return Promise.resolve(items);
        },
      ),
    },
    purchaseOrder: {
      create: jest.fn(
        ({
          data,
        }: {
          data: {
            tenantId: string;
            locationId: string;
            supplierId: string;
            total: number;
            items: StoredPurchaseOrderItem[];
          };
        }) => {
          const now = new Date();
          const record: StoredPurchaseOrder = {
            id: crypto.randomUUID(),
            tenantId: data.tenantId,
            locationId: data.locationId,
            supplierId: data.supplierId,
            total: data.total,
            items: data.items,
            createdAt: now,
            updatedAt: now,
          };
          purchaseOrdersById.set(record.id, record);
          return Promise.resolve(record);
        },
      ),
      findMany: jest.fn(
        ({
          where,
          include,
          orderBy,
        }: {
          where?: { tenantId?: string };
          include?: { supplier?: boolean };
          orderBy?: { createdAt?: 'asc' | 'desc' };
        } = {}) => {
          let items = Array.from(purchaseOrdersById.values());
          if (where?.tenantId) {
            items = items.filter((po) => po.tenantId === where.tenantId);
          }
          if (orderBy?.createdAt) {
            const dir = orderBy.createdAt === 'asc' ? 1 : -1;
            items.sort(
              (a, b) => dir * (a.createdAt.getTime() - b.createdAt.getTime()),
            );
          }
          if (include?.supplier) {
            return Promise.resolve(
              items.map((po) => {
                const sup = suppliersById.get(po.supplierId);
                return {
                  ...po,
                  supplier: sup
                    ? {
                        id: sup.id,
                        legalName: sup.legalName,
                        taxId: sup.taxId,
                        contactEmail: sup.contactEmail,
                      }
                    : null,
                };
              }),
            );
          }
          return Promise.resolve(items);
        },
      ),
    },
  };

  beforeAll(async () => {
    const now = new Date();

    // Manager: has suppliers.catalog.manage
    const managerHash = await bcrypt.hash(managerPassword, 10);
    const manager: StoredUser = {
      id: managerUserId,
      email: managerEmail,
      passwordHash: managerHash,
      fullName: 'Procurement Manager',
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
        name: 'Procurement Manager',
        permissions: [{ permission: { code: 'suppliers.catalog.manage' } }],
      },
    });

    // Viewer: authenticated member WITHOUT suppliers.catalog.manage
    const viewerHash = await bcrypt.hash(viewerPassword, 10);
    const viewer: StoredUser = {
      id: viewerUserId,
      email: viewerEmail,
      passwordHash: viewerHash,
      fullName: 'Procurement Viewer',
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
        name: 'Procurement Viewer',
        permissions: [{ permission: { code: 'suppliers.read' } }],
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
        `Suppliers test setup failed: manager login returned ${managerLogin.status} ` +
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
        `Suppliers test setup failed: viewer login returned ${viewerLogin.status} ` +
          JSON.stringify(viewerLogin.body),
      );
    }
    viewerToken = (viewerLogin.body as AuthTokensBody).accessToken;
  });

  beforeEach(() => {
    suppliersById.clear();
    purchaseOrdersById.clear();
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  // -------------------------------------------------------------------------
  // POST /api/v1/suppliers
  // -------------------------------------------------------------------------

  it('POST /suppliers creates a supplier with valid fields', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/suppliers')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        legalName: 'Moinho Paulista Ltda',
        taxId: '12.345.678/0001-90',
        contactEmail: 'sales@moinhopaulista.com.br',
      })
      .expect(201);

    const body = res.body as SupplierBody;
    expect(body.id).toBeDefined();
    expect(body.legalName).toBe('Moinho Paulista Ltda');
    expect(body.taxId).toBe('12.345.678/0001-90');
    expect(body.contactEmail).toBe('sales@moinhopaulista.com.br');
    expect(suppliersById.size).toBe(1);
  });

  it('POST /suppliers rejects an invalid contactEmail', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/suppliers')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        legalName: 'Bad Email Supplier',
        taxId: '99999999999',
        contactEmail: 'not-an-email',
      })
      .expect(400);
  });

  it('POST /suppliers rejects missing required fields', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/suppliers')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ taxId: '123', contactEmail: 'a@b.com' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/suppliers')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ legalName: 'No Tax', contactEmail: 'a@b.com' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/suppliers')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ legalName: 'No Email', taxId: '123' })
      .expect(400);
  });

  it('POST /suppliers rejects unknown properties (forbidNonWhitelisted)', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/suppliers')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        legalName: 'Sneaky Supplier',
        taxId: '00000000000',
        contactEmail: 'sneak@example.com',
        tenantId: 'spoofed',
      })
      .expect(400);
  });

  it('POST /suppliers returns 403 when the user lacks suppliers.catalog.manage', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/suppliers')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({
        legalName: 'Denied Supplier',
        taxId: '00000000000',
        contactEmail: 'denied@example.com',
      })
      .expect(403);
  });

  it('POST /suppliers returns 401 when unauthenticated', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/suppliers')
      .send({
        legalName: 'No Auth Supplier',
        taxId: '00000000000',
        contactEmail: 'noauth@example.com',
      })
      .expect(401);
  });

  // -------------------------------------------------------------------------
  // GET /api/v1/suppliers
  // -------------------------------------------------------------------------

  it('GET /suppliers returns all suppliers with catalogItems filtered by isAvailable = true', async () => {
    // Seed two suppliers with mixed catalog items
    suppliersById.set('sup-a', {
      id: 'sup-a',
      legalName: 'Supplier A',
      taxId: '11111111111',
      contactEmail: 'a@example.com',
      catalogItems: [
        { id: 'ci-1', name: 'Flour 25kg', isAvailable: true },
        { id: 'ci-2', name: 'Discontinued Yeast', isAvailable: false },
      ],
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    suppliersById.set('sup-b', {
      id: 'sup-b',
      legalName: 'Supplier B',
      taxId: '22222222222',
      contactEmail: 'b@example.com',
      catalogItems: [{ id: 'ci-3', name: 'Sugar 10kg', isAvailable: true }],
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const res = await request(app.getHttpServer())
      .get('/api/v1/suppliers')
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(200);

    const body = res.body as SupplierWithCatalogBody[];
    expect(body).toHaveLength(2);

    const a = body.find((s) => s.id === 'sup-a');
    const b = body.find((s) => s.id === 'sup-b');
    expect(a).toBeDefined();
    expect(b).toBeDefined();

    // isAvailable:false must be filtered out
    expect(a?.catalogItems.map((ci) => ci.id)).toEqual(['ci-1']);
    expect(b?.catalogItems.map((ci) => ci.id)).toEqual(['ci-3']);
  });

  it('GET /suppliers succeeds for an authenticated user without suppliers.catalog.manage', async () => {
    // The list route has no @RequirePermissions — only auth is required
    const res = await request(app.getHttpServer())
      .get('/api/v1/suppliers')
      .set('Authorization', `Bearer ${viewerToken}`)
      .expect(200);

    expect(Array.isArray(res.body)).toBe(true);
  });

  it('GET /suppliers returns 401 when unauthenticated', async () => {
    await request(app.getHttpServer()).get('/api/v1/suppliers').expect(401);
  });

  // -------------------------------------------------------------------------
  // POST /api/v1/suppliers/purchase-orders
  // -------------------------------------------------------------------------

  it('POST /purchase-orders creates a PO tied to the JWT tenant with serialized items', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/suppliers/purchase-orders')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        locationId: validLocationId,
        supplierId: validSupplierId,
        total: 1500,
        items: [
          {
            catalogItemId: validCatalogItemId,
            name: 'Wheat Flour 25kg',
            quantity: 10,
            unitPrice: 150,
          },
          {
            name: 'Sugar 10kg',
            quantity: 5,
            unitPrice: 30,
          },
        ],
      })
      .expect(201);

    const body = res.body as PurchaseOrderBody;
    expect(body.id).toBeDefined();
    expect(body.tenantId).toBe(activeTenantId);
    expect(body.locationId).toBe(validLocationId);
    expect(body.supplierId).toBe(validSupplierId);
    expect(body.total).toBe(1500);
    expect(body.items).toHaveLength(2);

    // Items are stored as JSON, preserving the optional catalogItemId
    expect(body.items[0]).toEqual({
      catalogItemId: validCatalogItemId,
      name: 'Wheat Flour 25kg',
      quantity: 10,
      unitPrice: 150,
    });
    expect(body.items[1]).toEqual({
      name: 'Sugar 10kg',
      quantity: 5,
      unitPrice: 30,
    });
    expect(purchaseOrdersById.size).toBe(1);
  });

  it('POST /purchase-orders accepts a PO with total = 0', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/suppliers/purchase-orders')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        locationId: validLocationId,
        supplierId: validSupplierId,
        total: 0,
        items: [{ name: 'Sample', quantity: 1, unitPrice: 0 }],
      })
      .expect(201);

    const body = res.body as PurchaseOrderBody;
    expect(body.total).toBe(0);
  });

  it('POST /purchase-orders rejects non-UUID locationId and supplierId', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/suppliers/purchase-orders')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        locationId: 'not-a-uuid',
        supplierId: validSupplierId,
        total: 100,
        items: [{ name: 'Item', quantity: 1, unitPrice: 100 }],
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/suppliers/purchase-orders')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        locationId: validLocationId,
        supplierId: 'not-a-uuid',
        total: 100,
        items: [{ name: 'Item', quantity: 1, unitPrice: 100 }],
      })
      .expect(400);
  });

  it('POST /purchase-orders rejects a negative total', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/suppliers/purchase-orders')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        locationId: validLocationId,
        supplierId: validSupplierId,
        total: -1,
        items: [{ name: 'Item', quantity: 1, unitPrice: 10 }],
      })
      .expect(400);
  });

  it('POST /purchase-orders rejects missing required scalar fields', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/suppliers/purchase-orders')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        locationId: validLocationId,
        supplierId: validSupplierId,
        // total missing
        items: [{ name: 'Item', quantity: 1, unitPrice: 10 }],
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/suppliers/purchase-orders')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        locationId: validLocationId,
        supplierId: validSupplierId,
        total: 100,
        // items missing
      })
      .expect(400);
  });

  it('POST /purchase-orders rejects items with invalid nested fields', async () => {
    // quantity below Min(0.001)
    await request(app.getHttpServer())
      .post('/api/v1/suppliers/purchase-orders')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        locationId: validLocationId,
        supplierId: validSupplierId,
        total: 100,
        items: [{ name: 'Zero Qty', quantity: 0, unitPrice: 10 }],
      })
      .expect(400);

    // negative unitPrice
    await request(app.getHttpServer())
      .post('/api/v1/suppliers/purchase-orders')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        locationId: validLocationId,
        supplierId: validSupplierId,
        total: 100,
        items: [{ name: 'Neg Price', quantity: 1, unitPrice: -1 }],
      })
      .expect(400);

    // missing name
    await request(app.getHttpServer())
      .post('/api/v1/suppliers/purchase-orders')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        locationId: validLocationId,
        supplierId: validSupplierId,
        total: 100,
        items: [{ quantity: 1, unitPrice: 10 }],
      })
      .expect(400);

    // invalid catalogItemId (not a UUID when supplied)
    await request(app.getHttpServer())
      .post('/api/v1/suppliers/purchase-orders')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        locationId: validLocationId,
        supplierId: validSupplierId,
        total: 100,
        items: [
          {
            catalogItemId: 'not-a-uuid',
            name: 'Bad Catalog Ref',
            quantity: 1,
            unitPrice: 10,
          },
        ],
      })
      .expect(400);
  });

  it('POST /purchase-orders rejects unknown top-level and nested properties', async () => {
    // Unknown top-level property
    await request(app.getHttpServer())
      .post('/api/v1/suppliers/purchase-orders')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        locationId: validLocationId,
        supplierId: validSupplierId,
        total: 100,
        tenantId: 'spoofed',
        items: [{ name: 'Item', quantity: 1, unitPrice: 10 }],
      })
      .expect(400);

    // Unknown nested property
    await request(app.getHttpServer())
      .post('/api/v1/suppliers/purchase-orders')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        locationId: validLocationId,
        supplierId: validSupplierId,
        total: 100,
        items: [
          {
            name: 'Item',
            quantity: 1,
            unitPrice: 10,
            subtotal: 999,
          },
        ],
      })
      .expect(400);
  });

  it('POST /purchase-orders succeeds for an authenticated user without suppliers.catalog.manage', async () => {
    // No @RequirePermissions on this route — only auth required
    await request(app.getHttpServer())
      .post('/api/v1/suppliers/purchase-orders')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({
        locationId: validLocationId,
        supplierId: validSupplierId,
        total: 250,
        items: [{ name: 'Item', quantity: 1, unitPrice: 250 }],
      })
      .expect(201);
  });

  it('POST /purchase-orders returns 401 when unauthenticated', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/suppliers/purchase-orders')
      .send({
        locationId: validLocationId,
        supplierId: validSupplierId,
        total: 100,
        items: [{ name: 'Item', quantity: 1, unitPrice: 10 }],
      })
      .expect(401);
  });

  // -------------------------------------------------------------------------
  // GET /api/v1/suppliers/purchase-orders
  // -------------------------------------------------------------------------

  it('GET /purchase-orders returns only active-tenant POs, newest first, with supplier included', async () => {
    // Seed a supplier so `include: { supplier: true }` has something to resolve
    suppliersById.set('sup-list', {
      id: 'sup-list',
      legalName: 'List Supplier',
      taxId: '12345678900',
      contactEmail: 'list@example.com',
      catalogItems: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const base = Date.now();
    purchaseOrdersById.set('po-old', {
      id: 'po-old',
      tenantId: activeTenantId,
      locationId: validLocationId,
      supplierId: 'sup-list',
      total: 100,
      items: [],
      createdAt: new Date(base - 3000),
      updatedAt: new Date(base - 3000),
    });
    purchaseOrdersById.set('po-mid', {
      id: 'po-mid',
      tenantId: activeTenantId,
      locationId: validLocationId,
      supplierId: 'sup-list',
      total: 200,
      items: [],
      createdAt: new Date(base - 2000),
      updatedAt: new Date(base - 2000),
    });
    purchaseOrdersById.set('po-new', {
      id: 'po-new',
      tenantId: activeTenantId,
      locationId: validLocationId,
      supplierId: 'sup-list',
      total: 300,
      items: [],
      createdAt: new Date(base - 1000),
      updatedAt: new Date(base - 1000),
    });
    // PO for another tenant — must never appear
    purchaseOrdersById.set('po-foreign', {
      id: 'po-foreign',
      tenantId: otherTenantId,
      locationId: validLocationId,
      supplierId: 'sup-list',
      total: 999,
      items: [],
      createdAt: new Date(base),
      updatedAt: new Date(base),
    });

    const res = await request(app.getHttpServer())
      .get('/api/v1/suppliers/purchase-orders')
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(200);

    const body = res.body as PurchaseOrderWithSupplierBody[];
    expect(Array.isArray(body)).toBe(true);
    expect(body).toHaveLength(3);
    expect(body.map((po) => po.id)).toEqual(['po-new', 'po-mid', 'po-old']);

    // Every PO has its supplier attached
    for (const po of body) {
      expect(po.supplier).toBeDefined();
      expect(po.supplier?.id).toBe('sup-list');
      expect(po.supplier?.legalName).toBe('List Supplier');
    }

    // Cross-tenant PO excluded
    expect(body.some((po) => po.tenantId === otherTenantId)).toBe(false);
  });

  it('GET /purchase-orders succeeds for an authenticated user without suppliers.catalog.manage', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/suppliers/purchase-orders')
      .set('Authorization', `Bearer ${viewerToken}`)
      .expect(200);

    expect(Array.isArray(res.body)).toBe(true);
  });

  it('GET /purchase-orders returns 401 when unauthenticated', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/suppliers/purchase-orders')
      .expect(401);
  });
});
