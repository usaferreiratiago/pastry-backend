import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ConversationType } from '@prisma/client';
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

interface StoredConversation {
  id: string;
  tenantId: string;
  createdById: string;
  type: string;
  title: string | null;
  requiresAck: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface StoredMessage {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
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

interface ConversationBody {
  id: string;
  tenantId: string;
  createdById: string;
  type: string;
  title: string | null;
  requiresAck: boolean;
}

interface MessageBody {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
}

// Enumerate valid ConversationType values at runtime so the tests stay
// resilient if the enum grows or is renamed.
const VALID_CONVERSATION_TYPES = Object.values(ConversationType);
const VALID_TYPE = VALID_CONVERSATION_TYPES[0];
const INVALID_TYPE = 'INVALID_CONVERSATION_TYPE_DOES_NOT_EXIST';

describe('MessagingModule (e2e)', () => {
  let app: INestApplication<App>;
  let managerToken: string;
  let viewerToken: string;

  const activeTenantId = '11111111-1111-4111-8111-111111111111';
  const otherTenantId = '22222222-2222-4222-8222-222222222222';

  const managerUserId = '33333333-3333-4333-8333-333333333333';
  const managerEmail = 'messaging-manager@pastrybrand.com';
  const managerPassword = 'StrongPassword123!';

  const viewerUserId = '44444444-4444-4444-8444-444444444444';
  const viewerEmail = 'messaging-viewer@pastrybrand.com';
  const viewerPassword = 'StrongPassword123!';

  const usersByEmail = new Map<string, StoredUser>();
  const usersById = new Map<string, StoredUser>();
  const membershipsByKey = new Map<string, StoredMembership>();
  const conversationsById = new Map<string, StoredConversation>();
  const messagesById = new Map<string, StoredMessage>();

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
    conversation: {
      create: jest.fn(
        ({
          data,
        }: {
          data: {
            tenantId: string;
            createdById: string;
            type: string;
            title?: string;
            requiresAck: boolean;
          };
        }) => {
          const now = new Date();
          const record: StoredConversation = {
            id: crypto.randomUUID(),
            tenantId: data.tenantId,
            createdById: data.createdById,
            type: data.type,
            title: data.title ?? null,
            requiresAck: data.requiresAck,
            createdAt: now,
            updatedAt: now,
          };
          conversationsById.set(record.id, record);
          return Promise.resolve(record);
        },
      ),
      findFirst: jest.fn(
        ({ where }: { where: { id: string; tenantId: string } }) => {
          const item = conversationsById.get(where.id);
          if (!item || item.tenantId !== where.tenantId) {
            return Promise.resolve(null);
          }
          return Promise.resolve(item);
        },
      ),
      findMany: jest.fn(
        ({
          where,
          orderBy,
        }: {
          where: { tenantId: string };
          orderBy?: { createdAt?: 'asc' | 'desc' };
        }) => {
          const items = Array.from(conversationsById.values()).filter(
            (c) => c.tenantId === where.tenantId,
          );
          const dir = orderBy?.createdAt === 'asc' ? 1 : -1;
          items.sort(
            (a, b) => dir * (a.createdAt.getTime() - b.createdAt.getTime()),
          );
          return Promise.resolve(items);
        },
      ),
    },
    message: {
      create: jest.fn(
        ({
          data,
        }: {
          data: {
            conversationId: string;
            senderId: string;
            content: string;
          };
        }) => {
          const record: StoredMessage = {
            id: crypto.randomUUID(),
            conversationId: data.conversationId,
            senderId: data.senderId,
            content: data.content,
            createdAt: new Date(),
          };
          messagesById.set(record.id, record);
          return Promise.resolve(record);
        },
      ),
    },
  };

  beforeAll(async () => {
    const now = new Date();

    // Manager: has chat.announcement.create
    const managerHash = await bcrypt.hash(managerPassword, 10);
    const manager: StoredUser = {
      id: managerUserId,
      email: managerEmail,
      passwordHash: managerHash,
      fullName: 'Messaging Manager',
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
        name: 'Messaging Manager',
        permissions: [{ permission: { code: 'chat.announcement.create' } }],
      },
    });

    // Viewer: authenticated member WITHOUT chat.announcement.create
    const viewerHash = await bcrypt.hash(viewerPassword, 10);
    const viewer: StoredUser = {
      id: viewerUserId,
      email: viewerEmail,
      passwordHash: viewerHash,
      fullName: 'Messaging Viewer',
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
        name: 'Messaging Viewer',
        permissions: [{ permission: { code: 'chat.read' } }],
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
        `Messaging test setup failed: manager login returned ${managerLogin.status} ` +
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
        `Messaging test setup failed: viewer login returned ${viewerLogin.status} ` +
          JSON.stringify(viewerLogin.body),
      );
    }
    viewerToken = (viewerLogin.body as AuthTokensBody).accessToken;
  });

  beforeEach(() => {
    conversationsById.clear();
    messagesById.clear();
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  // -------------------------------------------------------------------------
  // POST /api/v1/messaging/conversations
  // -------------------------------------------------------------------------

  it('POST /conversations creates a conversation with only required fields', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/messaging/conversations')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ type: VALID_TYPE })
      .expect(201);

    const body = res.body as ConversationBody;
    expect(body.id).toBeDefined();
    expect(body.tenantId).toBe(activeTenantId);
    expect(body.createdById).toBe(managerUserId);
    expect(body.type).toBe(VALID_TYPE);
    expect(body.title).toBeNull();
    expect(body.requiresAck).toBe(false);
    expect(conversationsById.size).toBe(1);
  });

  it('POST /conversations creates a conversation with requiresAck = true and a title', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/messaging/conversations')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        type: VALID_TYPE,
        title: 'Store Closure Notice',
        requiresAck: true,
      })
      .expect(201);

    const body = res.body as ConversationBody;
    expect(body.title).toBe('Store Closure Notice');
    expect(body.requiresAck).toBe(true);
  });

  it('POST /conversations rejects a missing type', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/messaging/conversations')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ title: 'No Type' })
      .expect(400);
  });

  it('POST /conversations rejects an invalid type', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/messaging/conversations')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ type: INVALID_TYPE })
      .expect(400);
  });

  it('POST /conversations rejects a non-boolean requiresAck', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/messaging/conversations')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ type: VALID_TYPE, requiresAck: 'yes' })
      .expect(400);
  });

  it('POST /conversations rejects unknown properties (forbidNonWhitelisted)', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/messaging/conversations')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ type: VALID_TYPE, createdById: 'spoofed-user' })
      .expect(400);
  });

  it('POST /conversations returns 403 when the user lacks chat.announcement.create', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/messaging/conversations')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ type: VALID_TYPE })
      .expect(403);
  });

  it('POST /conversations returns 401 when unauthenticated', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/messaging/conversations')
      .send({ type: VALID_TYPE })
      .expect(401);
  });

  // -------------------------------------------------------------------------
  // GET /api/v1/messaging/conversations
  // -------------------------------------------------------------------------

  it('GET /conversations returns only active-tenant conversations, newest first', async () => {
    const base = Date.now();
    conversationsById.set('conv-old', {
      id: 'conv-old',
      tenantId: activeTenantId,
      createdById: managerUserId,
      type: VALID_TYPE,
      title: 'Old Announcement',
      requiresAck: false,
      createdAt: new Date(base - 3000),
      updatedAt: new Date(base - 3000),
    });
    conversationsById.set('conv-mid', {
      id: 'conv-mid',
      tenantId: activeTenantId,
      createdById: managerUserId,
      type: VALID_TYPE,
      title: 'Mid Announcement',
      requiresAck: false,
      createdAt: new Date(base - 2000),
      updatedAt: new Date(base - 2000),
    });
    conversationsById.set('conv-new', {
      id: 'conv-new',
      tenantId: activeTenantId,
      createdById: managerUserId,
      type: VALID_TYPE,
      title: 'New Announcement',
      requiresAck: true,
      createdAt: new Date(base - 1000),
      updatedAt: new Date(base - 1000),
    });
    conversationsById.set('conv-foreign', {
      id: 'conv-foreign',
      tenantId: otherTenantId,
      createdById: 'someone-else',
      type: VALID_TYPE,
      title: 'Foreign Conversation',
      requiresAck: false,
      createdAt: new Date(base),
      updatedAt: new Date(base),
    });

    const res = await request(app.getHttpServer())
      .get('/api/v1/messaging/conversations')
      .set('Authorization', `Bearer ${managerToken}`)
      .expect(200);

    const body = res.body as ConversationBody[];
    expect(Array.isArray(body)).toBe(true);
    expect(body).toHaveLength(3);
    expect(body.map((c) => c.id)).toEqual(['conv-new', 'conv-mid', 'conv-old']);
    expect(body.some((c) => c.tenantId === otherTenantId)).toBe(false);
  });

  it('GET /conversations succeeds for an authenticated user without chat.announcement.create', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/messaging/conversations')
      .set('Authorization', `Bearer ${viewerToken}`)
      .expect(200);

    const body = res.body as ConversationBody[];
    expect(Array.isArray(body)).toBe(true);
  });

  it('GET /conversations returns 401 when unauthenticated', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/messaging/conversations')
      .expect(401);
  });

  // -------------------------------------------------------------------------
  // POST /api/v1/messaging/conversations/:id/messages
  // -------------------------------------------------------------------------

  it('POST /conversations/:id/messages creates a message in an active-tenant conversation', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/messaging/conversations')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ type: VALID_TYPE, title: 'Daily Notes' })
      .expect(201);
    const conversation = createRes.body as ConversationBody;

    const res = await request(app.getHttpServer())
      .post(`/api/v1/messaging/conversations/${conversation.id}/messages`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ content: 'Oven is at 220C, croissants are ready.' })
      .expect(201);

    const body = res.body as MessageBody;
    expect(body.id).toBeDefined();
    expect(body.conversationId).toBe(conversation.id);
    expect(body.senderId).toBe(managerUserId);
    expect(body.content).toBe('Oven is at 220C, croissants are ready.');
    expect(messagesById.size).toBe(1);
  });

  it('POST /conversations/:id/messages allows any authenticated tenant member to send', async () => {
    // Seed a conversation in the active tenant
    conversationsById.set('conv-team', {
      id: 'conv-team',
      tenantId: activeTenantId,
      createdById: managerUserId,
      type: VALID_TYPE,
      title: 'Team Chat',
      requiresAck: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const res = await request(app.getHttpServer())
      .post('/api/v1/messaging/conversations/conv-team/messages')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ content: 'Ack!' })
      .expect(201);

    const body = res.body as MessageBody;
    expect(body.senderId).toBe(viewerUserId);
    expect(body.conversationId).toBe('conv-team');
  });

  it('POST /conversations/:id/messages returns 404 for a nonexistent conversation', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/messaging/conversations/does-not-exist/messages')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ content: 'Hello' })
      .expect(404);
  });

  it('POST /conversations/:id/messages returns 404 for a conversation in another tenant', async () => {
    conversationsById.set('conv-foreign-msg', {
      id: 'conv-foreign-msg',
      tenantId: otherTenantId,
      createdById: 'someone-else',
      type: VALID_TYPE,
      title: 'Foreign Chat',
      requiresAck: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await request(app.getHttpServer())
      .post('/api/v1/messaging/conversations/conv-foreign-msg/messages')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ content: 'Trying to cross tenant boundary' })
      .expect(404);
  });

  it('POST /conversations/:id/messages rejects missing content', async () => {
    conversationsById.set('conv-empty-content', {
      id: 'conv-empty-content',
      tenantId: activeTenantId,
      createdById: managerUserId,
      type: VALID_TYPE,
      title: 'Notes',
      requiresAck: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await request(app.getHttpServer())
      .post('/api/v1/messaging/conversations/conv-empty-content/messages')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({})
      .expect(400);
  });

  it('POST /conversations/:id/messages rejects non-string content', async () => {
    conversationsById.set('conv-bad-content', {
      id: 'conv-bad-content',
      tenantId: activeTenantId,
      createdById: managerUserId,
      type: VALID_TYPE,
      title: 'Notes',
      requiresAck: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await request(app.getHttpServer())
      .post('/api/v1/messaging/conversations/conv-bad-content/messages')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ content: 12345 })
      .expect(400);
  });

  it('POST /conversations/:id/messages returns 401 when unauthenticated', async () => {
    conversationsById.set('conv-noauth', {
      id: 'conv-noauth',
      tenantId: activeTenantId,
      createdById: managerUserId,
      type: VALID_TYPE,
      title: 'No Auth',
      requiresAck: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await request(app.getHttpServer())
      .post('/api/v1/messaging/conversations/conv-noauth/messages')
      .send({ content: 'No token' })
      .expect(401);
  });
});
