import { PrismaPg } from '@prisma/adapter-pg';

import { type Prisma, PrismaClient } from '../../generated/prisma/client';

/**
 * Build a PrismaClient on the node-postgres driver adapter.
 *
 * Prisma 7 no longer ships a query engine that opens its own connections: the
 * client must be handed a driver adapter. Every entry point (the server, the
 * seed, the user-creation script) goes through here so they connect the same
 * way.
 *
 * The URL is read when the client is built, not at import time, and a missing
 * one is not an error until the first query, which is how Prisma 6 behaved.
 */
export function createPrismaClient(
  options: Omit<Prisma.PrismaClientOptions, 'adapter' | 'accelerateUrl'> = {}
): PrismaClient {
  const adapter = new PrismaPg({ connectionString: process.env['DATABASE_URL'] });
  return new PrismaClient({ ...options, adapter });
}
