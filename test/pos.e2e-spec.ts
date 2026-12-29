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

interface StoredCashSession {
  id: string;
  tenantId: string;
  locationId: string;
  openedById: string;
  openingAmount: number;
  closedAt: Date | null;
  closingAmount: number | null;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredSale {
  id: string;
  tenantId: string;
  locationId: string;
  cashSessionId: string;
  idempotencyKey: string;
  paymentMethod: string;
  paymentRef: string | null;
  totalAmount: number;
  createdAt: Date;
}

interface StoredSaleItem {
  id: string;
  saleId: string;
  productId: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

interface AuthTokensBody {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

interface CashSessionBody {
  id: string;
  tenantId: string;
  locationId: string;
  openedById: string;
  openingAmount: number;
}

interface SaleBody {
  id: string;
  tenantId: string;
  locationId: string;
  cashSessionId: string;
  idempotencyKey: string;
  paymentMethod: string;
  paymentRef: string | null;
  totalAmount: number;
  items: Array<{
    id: string;
    saleId: string;
    productId: string;
    quantity: number;
    unitPrice: number;
    subtotal: number;
  }>;
}

describe('PosModule (e2e)', () => {
  let app: INestApplication<App>;
  let accessToken: string;

  const activeTenantId = '11111111-1111-4111-8111-111111111111';
  const operatorUserId = '33333333-3333-4333-8333-333333333333';
  const operatorEmail = 'pos-operator@pastrybrand.com';
  const operatorPassword = 'StrongPassword123!';

  const locationId = '44444444-4444-4444-8444-444444444444';
  const cashSessionId = '55555555-5555-4555-8555-555555555555';
  const productA = '66666666-6666-4666-8666-666666666666';
  const productB = '77777777-7777-4777-8777-777777777777';

  const usersByEmail = new Map<string, StoredUser>();
  const usersById = new Map<string, StoredUser>();
  const membershipsByKey = new Map<string, StoredMembership>();
  const cashSessionsById = new Map<string, StoredCashSession>();
  const salesById = new Map<string, StoredSale>();
  const salesByKey = new Map<string, StoredSale>();
  const saleItemsBySaleId = new Map<string, StoredSaleItem[]>();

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
    cashSession: {
      create: jest.fn(
        ({
          data,
        }: {
          data: {
            tenantId: string;
            locationId: string;
            openedById: string;
            openingAmount: number;
          };
        }) => {
          const now = new Date();
          const record: StoredCashSession = {
            id: crypto.randomUUID(),
            tenantId: data.tenantId,
            locationId: data.locationId,
            openedById: data.openedById,
            openingAmount: data.openingAmount,
            closedAt: null,
            closingAmount: null,
            createdAt: now,
            updatedAt: now,
          };
          cashSessionsById.set(record.id, record);
          return Promise.resolve(record);
        },
      ),
    },
    sale: {
      findUnique: jest.fn(
        ({ where }: { where: { idempotencyKey?: string; id?: string } }) => {
          let sale: StoredSale | undefined;
          if (where.idempotencyKey) {
            sale = salesByKey.get(where.idempotencyKey);
          } else if (where.id) {
            sale = salesById.get(where.id);
          }
          if (!sale) {
            return Promise.resolve(null);
          }
          return Promise.resolve({
            ...sale,
            items: saleItemsBySaleId.get(sale.id) ?? [],
          });
        },
      ),
      create: jest.fn(
        ({
          data,
        }: {
          data: {
            tenantId: string;
            locationId: string;
            cashSessionId: string;
            idempotencyKey: string;
            paymentMethod: string;
            paymentRef?: string;
            totalAmount: number;
            items: {
              create: Array<{
                productId: string;
                quantity: number;
                unitPrice: number;
                subtotal: number;
              }>;
            };
          };
        }) => {
          const sale: StoredSale = {
            id: crypto.randomUUID(),
            tenantId: data.tenantId,
            locationId: data.locationId,
            cashSessionId: data.cashSessionId,
            idempotencyKey: data.idempotencyKey,
            paymentMethod: data.paymentMethod,
            paymentRef: data.paymentRef ?? null,
            totalAmount: data.totalAmount,
            createdAt: new Date(),
          };
          const items: StoredSaleItem[] = data.items.create.map((item) => ({
            id: crypto.randomUUID(),
            saleId: sale.id,
            productId: item.productId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            subtotal: item.subtotal,
          }));
          salesById.set(sale.id, sale);
          salesByKey.set(sale.idempotencyKey, sale);
          saleItemsBySaleId.set(sale.id, items);
          return Promise.resolve({ ...sale, items });
        },
      ),
    },
  };

  beforeAll(async () => {
    const now = new Date();
    const passwordHash = await bcrypt.hash(operatorPassword, 10);
    const operator: StoredUser = {
      id: operatorUserId,
      email: operatorEmail,
      passwordHash,
      fullName: 'POS Operator',
      isPlatformAdmin: false,
      mfaEnabled: false,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    usersByEmail.set(operator.email.toLowerCase(), operator);
    usersById.set(operator.id, operator);

    // The POS controller declares no @RequirePermissions, so an ACTIVE
    // membership with no specific permissions is enough to reach the routes.
    membershipsByKey.set(`${activeTenantId}:${operatorUserId}`, {
      id: crypto.randomUUID(),
      tenantId: activeTenantId,
      userId: operatorUserId,
      roleId: crypto.randomUUID(),
      regionId: null,
      locationId: null,
      status: 'ACTIVE',
      role: {
        id: crypto.randomUUID(),
        name: 'POS Operator',
        permissions: [{ permission: { code: 'pos.operate' } }],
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
        email: operatorEmail,
        password: operatorPassword,
        tenantId: activeTenantId,
      });
    if (loginRes.status !== 200) {
      throw new Error(
        `POS test setup failed: login returned ${loginRes.status} ` +
          JSON.stringify(loginRes.body),
      );
    }
    accessToken = (loginRes.body as AuthTokensBody).accessToken;
  });

  beforeEach(() => {
    cashSessionsById.clear();
    salesById.clear();
    salesByKey.clear();
    saleItemsBySaleId.clear();
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  // -------------------------------------------------------------------------
  // POST /api/v1/pos/cash-sessions/open
  // -------------------------------------------------------------------------

  it('POST /cash-sessions/open creates a cash session tied to the active tenant and JWT user', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/pos/cash-sessions/open')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ locationId, openingAmount: 200 })
      .expect(201);

    const body = res.body as CashSessionBody;
    expect(body.id).toBeDefined();
    expect(body.tenantId).toBe(activeTenantId);
    expect(body.locationId).toBe(locationId);
    expect(body.openedById).toBe(operatorUserId);
    expect(body.openingAmount).toBe(200);
    expect(cashSessionsById.size).toBe(1);
  });

  it('POST /cash-sessions/open accepts an openingAmount of 0', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/pos/cash-sessions/open')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ locationId, openingAmount: 0 })
      .expect(201);

    const body = res.body as CashSessionBody;
    expect(body.openingAmount).toBe(0);
  });

  it('POST /cash-sessions/open rejects a non-UUID locationId', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/pos/cash-sessions/open')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ locationId: 'not-a-uuid', openingAmount: 100 })
      .expect(400);
  });

  it('POST /cash-sessions/open rejects a negative openingAmount', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/pos/cash-sessions/open')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ locationId, openingAmount: -1 })
      .expect(400);
  });

  it('POST /cash-sessions/open rejects missing required fields', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/pos/cash-sessions/open')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ openingAmount: 100 })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/pos/cash-sessions/open')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ locationId })
      .expect(400);
  });

  it('POST /cash-sessions/open rejects unknown properties (forbidNonWhitelisted)', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/pos/cash-sessions/open')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        locationId,
        openingAmount: 100,
        openedById: 'spoofed-user',
      })
      .expect(400);
  });

  it('POST /cash-sessions/open returns 401 when unauthenticated', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/pos/cash-sessions/open')
      .send({ locationId, openingAmount: 100 })
      .expect(401);
  });

  // -------------------------------------------------------------------------
  // POST /api/v1/pos/sales
  // -------------------------------------------------------------------------

  it('POST /sales creates a sale, computes totalAmount, and persists line items with subtotals', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/pos/sales')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        locationId,
        cashSessionId,
        idempotencyKey: 'sale-key-001',
        paymentMethod: 'PIX',
        items: [
          { productId: productA, quantity: 2, unitPrice: 12.5 },
          { productId: productB, quantity: 3, unitPrice: 10 },
        ],
      })
      .expect(201);

    const body = res.body as SaleBody;
    expect(body.id).toBeDefined();
    expect(body.tenantId).toBe(activeTenantId);
    expect(body.locationId).toBe(locationId);
    expect(body.cashSessionId).toBe(cashSessionId);
    expect(body.idempotencyKey).toBe('sale-key-001');
    expect(body.paymentMethod).toBe('PIX');
    expect(body.paymentRef).toBeNull();
    // 2 * 12.5 + 3 * 10 = 55
    expect(body.totalAmount).toBe(55);
    expect(body.items).toHaveLength(2);

    const itemA = body.items.find((i) => i.productId === productA);
    const itemB = body.items.find((i) => i.productId === productB);
    expect(itemA?.subtotal).toBe(25);
    expect(itemB?.subtotal).toBe(30);
    expect(salesById.size).toBe(1);
  });

  it('POST /sales accepts an optional paymentRef and persists it', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/pos/sales')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        locationId,
        cashSessionId,
        idempotencyKey: 'sale-key-002',
        paymentMethod: 'CARD',
        paymentRef: 'psp-ref-123456',
        items: [{ productId: productA, quantity: 1, unitPrice: 9.9 }],
      })
      .expect(201);

    const body = res.body as SaleBody;
    expect(body.paymentRef).toBe('psp-ref-123456');
    expect(body.totalAmount).toBe(9.9);
  });

  it('POST /sales is idempotent: a duplicate idempotencyKey returns the existing sale without creating another', async () => {
    const payload = {
      locationId,
      cashSessionId,
      idempotencyKey: 'sale-key-idem',
      paymentMethod: 'CASH',
      items: [
        { productId: productA, quantity: 1, unitPrice: 20 },
        { productId: productB, quantity: 2, unitPrice: 5 },
      ],
    };

    const first = await request(app.getHttpServer())
      .post('/api/v1/pos/sales')
      .set('Authorization', `Bearer ${accessToken}`)
      .send(payload)
      .expect(201);

    const firstBody = first.body as SaleBody;
    expect(firstBody.totalAmount).toBe(30);
    expect(prismaMock.sale.create).toHaveBeenCalledTimes(1);

    const second = await request(app.getHttpServer())
      .post('/api/v1/pos/sales')
      .set('Authorization', `Bearer ${accessToken}`)
      .send(payload)
      .expect(201);

    const secondBody = second.body as SaleBody;
    // Same sale returned, no new row created
    expect(secondBody.id).toBe(firstBody.id);
    expect(secondBody.totalAmount).toBe(30);
    expect(secondBody.items).toHaveLength(2);
    expect(prismaMock.sale.create).toHaveBeenCalledTimes(1);
    expect(salesById.size).toBe(1);
  });

  it('POST /sales rejects a non-UUID locationId', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/pos/sales')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        locationId: 'not-a-uuid',
        cashSessionId,
        idempotencyKey: 'k-invalid-location',
        paymentMethod: 'PIX',
        items: [{ productId: productA, quantity: 1, unitPrice: 10 }],
      })
      .expect(400);
  });

  it('POST /sales rejects a non-UUID cashSessionId', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/pos/sales')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        locationId,
        cashSessionId: 'not-a-uuid',
        idempotencyKey: 'k-invalid-session',
        paymentMethod: 'PIX',
        items: [{ productId: productA, quantity: 1, unitPrice: 10 }],
      })
      .expect(400);
  });

  it('POST /sales rejects missing required scalar fields', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/pos/sales')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        locationId,
        cashSessionId,
        paymentMethod: 'PIX',
        items: [{ productId: productA, quantity: 1, unitPrice: 10 }],
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/pos/sales')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        locationId,
        cashSessionId,
        idempotencyKey: 'k-missing-method',
        items: [{ productId: productA, quantity: 1, unitPrice: 10 }],
      })
      .expect(400);
  });

  it('POST /sales rejects a missing items array', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/pos/sales')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        locationId,
        cashSessionId,
        idempotencyKey: 'k-missing-items',
        paymentMethod: 'PIX',
      })
      .expect(400);
  });

  it('POST /sales rejects items with an invalid productId (nested validation)', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/pos/sales')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        locationId,
        cashSessionId,
        idempotencyKey: 'k-bad-product',
        paymentMethod: 'PIX',
        items: [{ productId: 'not-a-uuid', quantity: 1, unitPrice: 10 }],
      })
      .expect(400);
  });

  it('POST /sales rejects items with a negative quantity (Min 0.001)', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/pos/sales')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        locationId,
        cashSessionId,
        idempotencyKey: 'k-neg-qty',
        paymentMethod: 'PIX',
        items: [{ productId: productA, quantity: -1, unitPrice: 10 }],
      })
      .expect(400);
  });

  it('POST /sales rejects items with quantity 0 (below Min 0.001)', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/pos/sales')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        locationId,
        cashSessionId,
        idempotencyKey: 'k-zero-qty',
        paymentMethod: 'PIX',
        items: [{ productId: productA, quantity: 0, unitPrice: 10 }],
      })
      .expect(400);
  });

  it('POST /sales rejects items with a negative unitPrice', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/pos/sales')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        locationId,
        cashSessionId,
        idempotencyKey: 'k-neg-price',
        paymentMethod: 'PIX',
        items: [{ productId: productA, quantity: 1, unitPrice: -5 }],
      })
      .expect(400);
  });

  it('POST /sales rejects unknown properties on the sale and on line items', async () => {
    // Unknown top-level property
    await request(app.getHttpServer())
      .post('/api/v1/pos/sales')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        locationId,
        cashSessionId,
        idempotencyKey: 'k-extra-top',
        paymentMethod: 'PIX',
        totalAmount: 0, // not in DTO — service computes it
        items: [{ productId: productA, quantity: 1, unitPrice: 10 }],
      })
      .expect(400);

    // Unknown nested property on an item
    await request(app.getHttpServer())
      .post('/api/v1/pos/sales')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        locationId,
        cashSessionId,
        idempotencyKey: 'k-extra-nested',
        paymentMethod: 'PIX',
        items: [
          {
            productId: productA,
            quantity: 1,
            unitPrice: 10,
            subtotal: 999, // not in SaleItemDto — service computes it
          },
        ],
      })
      .expect(400);
  });

  it('POST /sales returns 401 when unauthenticated', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/pos/sales')
      .send({
        locationId,
        cashSessionId,
        idempotencyKey: 'k-noauth',
        paymentMethod: 'PIX',
        items: [{ productId: productA, quantity: 1, unitPrice: 10 }],
      })
      .expect(401);
  });
});
