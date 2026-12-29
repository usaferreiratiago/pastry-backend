/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/require-await */
/* eslint-disable prettier/prettier */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/database/prisma.service';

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

interface StoredRefreshToken {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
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

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

describe('AuthModule (e2e)', () => {
  let app: INestApplication<App>;
  let prismaMock: {
    $connect: jest.Mock;
    $disconnect: jest.Mock;
    $queryRaw: jest.Mock;
    user: {
      findUnique: jest.Mock;
      create: jest.Mock;
    };
    refreshToken: {
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    membership: {
      findUnique: jest.Mock;
    };
  };

  const usersByEmail = new Map<string, StoredUser>();
  const usersById = new Map<string, StoredUser>();
  const refreshTokensByHash = new Map<string, StoredRefreshToken>();
  const membershipsByKey = new Map<string, StoredMembership>();

  const activeTenantId = '11111111-1111-4111-8111-111111111111';
  const suspendedTenantId = '22222222-2222-4222-8222-222222222222';
  const otherTenantId = '33333333-3333-4333-8333-333333333333';

  beforeAll(async () => {
    prismaMock = {
      $connect: jest.fn().mockResolvedValue(undefined),
      $disconnect: jest.fn().mockResolvedValue(undefined),
      $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
      user: {
        findUnique: jest.fn(async ({ where }: { where: { id?: string; email?: string } }) => {
          if (where.email) {
            return usersByEmail.get(where.email.toLowerCase()) ?? null;
          }
          if (where.id) {
            return usersById.get(where.id) ?? null;
          }
          return null;
        }),
        create: jest.fn(
          async ({
            data,
          }: {
            data: {
              email: string;
              passwordHash: string;
              fullName: string;
            };
          }) => {
            const now = new Date();
            const record: StoredUser = {
              id: crypto.randomUUID(),
              email: data.email.toLowerCase(),
              passwordHash: data.passwordHash,
              fullName: data.fullName,
              isPlatformAdmin: false,
              mfaEnabled: false,
              isActive: true,
              createdAt: now,
              updatedAt: now,
            };
            usersByEmail.set(record.email, record);
            usersById.set(record.id, record);
            return record;
          },
        ),
      },
      refreshToken: {
        findUnique: jest.fn(async ({ where }: { where: { tokenHash: string } }) => {
          return refreshTokensByHash.get(where.tokenHash) ?? null;
        }),
        create: jest.fn(
          async ({
            data,
          }: {
            data: {
              userId: string;
              tokenHash: string;
              expiresAt: Date;
            };
          }) => {
            const record: StoredRefreshToken = {
              id: crypto.randomUUID(),
              userId: data.userId,
              tokenHash: data.tokenHash,
              expiresAt: data.expiresAt,
              revokedAt: null,
              createdAt: new Date(),
            };
            refreshTokensByHash.set(record.tokenHash, record);
            return record;
          },
        ),
        update: jest.fn(
          async ({
            where,
            data,
          }: {
            where: { id: string };
            data: { revokedAt: Date | null };
          }) => {
            for (const [hash, token] of refreshTokensByHash.entries()) {
              if (token.id === where.id) {
                const updated: StoredRefreshToken = {
                  ...token,
                  revokedAt: data.revokedAt,
                };
                refreshTokensByHash.set(hash, updated);
                return updated;
              }
            }
            throw new Error(`RefreshToken not found: ${where.id}`);
          },
        ),
      },
      membership: {
        findUnique: jest.fn(
          async ({
            where,
          }: {
            where: { tenantId_userId: { tenantId: string; userId: string } };
          }) => {
            const key = `${where.tenantId_userId.tenantId}:${where.tenantId_userId.userId}`;
            return membershipsByKey.get(key) ?? null;
          },
        ),
      },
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
    usersByEmail.clear();
    usersById.clear();
    refreshTokensByHash.clear();
    membershipsByKey.clear();
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  async function seedUser(params: {
    email: string;
    password: string;
    fullName: string;
    isActive?: boolean;
  }): Promise<StoredUser> {
    const now = new Date();
    const record: StoredUser = {
      id: crypto.randomUUID(),
      email: params.email.toLowerCase(),
      passwordHash: await bcrypt.hash(params.password, 10),
      fullName: params.fullName,
      isPlatformAdmin: false,
      mfaEnabled: false,
      isActive: params.isActive ?? true,
      createdAt: now,
      updatedAt: now,
    };
    usersByEmail.set(record.email, record);
    usersById.set(record.id, record);
    return record;
  }

  function seedMembership(params: {
    tenantId: string;
    userId: string;
    status: 'INVITED' | 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
    roleName: string;
    permissions: string[];
  }): void {
    const key = `${params.tenantId}:${params.userId}`;
    membershipsByKey.set(key, {
      id: crypto.randomUUID(),
      tenantId: params.tenantId,
      userId: params.userId,
      roleId: crypto.randomUUID(),
      regionId: null,
      locationId: null,
      status: params.status,
      role: {
        id: crypto.randomUUID(),
        name: params.roleName,
        permissions: params.permissions.map((code) => ({
          permission: { code },
        })),
      },
    });
  }

  it('POST /api/v1/auth/register creates a new user and normalizes email', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'Owner@PastryBrand.com',
        password: 'StrongPassword123!',
        fullName: 'Jane Doe',
      })
      .expect(201);

    expect(res.body).toMatchObject({
      email: 'owner@pastrybrand.com',
      fullName: 'Jane Doe',
    });
    expect(res.body.id).toBeDefined();
    expect(res.body.passwordHash).toBeUndefined();
  });

  it('POST /api/v1/auth/register rejects duplicate email with 409', async () => {
    await seedUser({
      email: 'dup@pastrybrand.com',
      password: 'StrongPassword123!',
      fullName: 'Duplicate User',
    });

    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'DUP@pastrybrand.com',
        password: 'StrongPassword123!',
        fullName: 'Duplicate User',
      })
      .expect(409);
  });

  it('POST /api/v1/auth/register rejects invalid payload via ValidationPipe', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: 'not-an-email',
        password: '123',
        fullName: 'Short Pass',
        extraField: 'forbidden',
      })
      .expect(400);
  });

  it('POST /api/v1/auth/login returns accessToken and refreshToken for valid credentials', async () => {
    const user = await seedUser({
      email: 'franchisee@pastrybrand.com',
      password: 'StrongPassword123!',
      fullName: 'Carlos Franchisee',
    });

    seedMembership({
      tenantId: activeTenantId,
      userId: user.id,
      status: 'ACTIVE',
      roleName: 'Franchisee',
      permissions: ['locations.manage'],
    });

    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'franchisee@pastrybrand.com',
        password: 'StrongPassword123!',
        tenantId: activeTenantId,
      })
      .expect(200);

    expect(typeof res.body.accessToken).toBe('string');
    expect(typeof res.body.refreshToken).toBe('string');
    expect(res.body.expiresIn).toBe(900);

    // Verify JWT authorizes tenant-scoped endpoint
    const tenantRes = await request(app.getHttpServer())
      .get('/api/v1/tenants/current')
      .set('Authorization', `Bearer ${res.body.accessToken}`)
      .expect(200);

    expect(tenantRes.body.id).toBe(activeTenantId);
  });

  it('POST /api/v1/auth/login rejects wrong password or inactive user with 401', async () => {
    await seedUser({
      email: 'active@pastrybrand.com',
      password: 'CorrectPassword123!',
      fullName: 'Active User',
    });

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'active@pastrybrand.com',
        password: 'WrongPassword!',
      })
      .expect(401);

    await seedUser({
      email: 'disabled@pastrybrand.com',
      password: 'CorrectPassword123!',
      fullName: 'Disabled User',
      isActive: false,
    });

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'disabled@pastrybrand.com',
        password: 'CorrectPassword123!',
      })
      .expect(401);
  });

  it('POST /api/v1/auth/refresh rotates refresh token and revokes reuse', async () => {
    const user = await seedUser({
      email: 'rotate@pastrybrand.com',
      password: 'StrongPassword123!',
      fullName: 'Token User',
    });

    seedMembership({
      tenantId: activeTenantId,
      userId: user.id,
      status: 'ACTIVE',
      roleName: 'Tenant Administrator',
      permissions: ['users.manage'],
    });

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'rotate@pastrybrand.com',
        password: 'StrongPassword123!',
        tenantId: activeTenantId,
      })
      .expect(200);

    const firstRefreshToken: string = loginRes.body.refreshToken;

    const refreshRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({
        refreshToken: firstRefreshToken,
        tenantId: activeTenantId,
      })
      .expect(200);

    expect(refreshRes.body.refreshToken).toBeDefined();
    expect(refreshRes.body.refreshToken).not.toBe(firstRefreshToken);
    expect(refreshTokensByHash.get(sha256(firstRefreshToken))?.revokedAt).not.toBeNull();

    // Reusing the rotated token must be rejected with 401
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({
        refreshToken: firstRefreshToken,
        tenantId: activeTenantId,
      })
      .expect(401);
  });

  it('POST /api/v1/auth/refresh rejects expired refresh tokens with 401', async () => {
    const user = await seedUser({
      email: 'expired@pastrybrand.com',
      password: 'StrongPassword123!',
      fullName: 'Expired User',
    });

    const rawExpiredToken = crypto.randomBytes(48).toString('hex');
    refreshTokensByHash.set(sha256(rawExpiredToken), {
      id: crypto.randomUUID(),
      userId: user.id,
      tokenHash: sha256(rawExpiredToken),
      expiresAt: new Date(Date.now() - 60_000),
      revokedAt: null,
      createdAt: new Date(Date.now() - 120_000),
    });

    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rawExpiredToken })
      .expect(401);
  });

  it('JwtStrategy rejects suspended or non-existent tenant memberships with 401', async () => {
    const user = await seedUser({
      email: 'suspended@pastrybrand.com',
      password: 'StrongPassword123!',
      fullName: 'Suspended Member',
    });

    seedMembership({
      tenantId: suspendedTenantId,
      userId: user.id,
      status: 'SUSPENDED',
      roleName: 'Franchisee',
      permissions: ['locations.manage'],
    });

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'suspended@pastrybrand.com',
        password: 'StrongPassword123!',
        tenantId: suspendedTenantId,
      })
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/tenants/current')
      .set('Authorization', `Bearer ${loginRes.body.accessToken}`)
      .expect(401);

    // Token scoped to a tenant where the user has no membership fails validation
    const unscopedLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'suspended@pastrybrand.com',
        password: 'StrongPassword123!',
        tenantId: otherTenantId,
      })
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/tenants/current')
      .set('Authorization', `Bearer ${unscopedLogin.body.accessToken}`)
      .expect(401);
  });

  it('PermissionsGuard denies access when tenant membership lacks required permissions', async () => {
    const user = await seedUser({
      email: 'employee@pastrybrand.com',
      password: 'StrongPassword123!',
      fullName: 'Cart Employee',
    });

    seedMembership({
      tenantId: activeTenantId,
      userId: user.id,
      status: 'ACTIVE',
      roleName: 'Employee',
      permissions: [],
    });

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'employee@pastrybrand.com',
        password: 'StrongPassword123!',
        tenantId: activeTenantId,
      })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/locations')
      .set('Authorization', `Bearer ${loginRes.body.accessToken}`)
      .send({
        name: 'Downtown Cart',
        code: 'CART-DT-01',
      })
      .expect(403);
  });
});
