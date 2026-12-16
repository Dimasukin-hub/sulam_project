import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

const cached = globalForPrisma.prisma;
const hasLatestModels =
  Boolean(cached) && typeof (cached as any).formExceptionLetterSulam !== 'undefined';

export const prisma = hasLatestModels
  ? cached!
  : new PrismaClient({
      log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
    });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
