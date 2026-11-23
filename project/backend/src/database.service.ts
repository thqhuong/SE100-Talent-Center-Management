import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class DatabaseService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    const url =
      process.env.POSTGRES_PRISMA_URL ||
      process.env.DATABASE_URL_POOLED ||
      process.env.DATABASE_URL;
    super(url ? { datasources: { db: { url } } } : undefined);
  }
  async onModuleInit() { await this.$connect(); }
  async onModuleDestroy() { await this.$disconnect(); }
}
