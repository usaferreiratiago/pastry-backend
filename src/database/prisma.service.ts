import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly pool?: Pool;

  constructor() {
    const databaseUrl = process.env.DATABASE_URL ?? '';
    const isSqlite =
      databaseUrl.startsWith('file:') ||
      process.env.PRISMA_PROVIDER === 'sqlite';

    if (isSqlite) {
      const adapter = new PrismaBetterSqlite3({
        url: databaseUrl || 'file:./prisma/dev.db',
      });
      super({ adapter });
    } else {
      const pool = new Pool({ connectionString: databaseUrl });
      const adapter = new PrismaPg(pool);
      super({ adapter });
      this.pool = pool;
    }
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
    if (this.pool) {
      await this.pool.end();
    }
  }
}
