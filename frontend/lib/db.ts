import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

// One client per server process; dev hot reloads reuse it through globalThis.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
}

// After `npm run db:generate`, hot reload loads a new PrismaClient class, but
// the cached instance still has the old models (new delegates are undefined).
// Replace a client built from an older generated class instead of reusing it.
const cached = globalForPrisma.prisma;
const stale = cached !== undefined && cached.constructor !== PrismaClient;
if (stale) void cached.$disconnect();

export const db = cached && !stale ? cached : createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
