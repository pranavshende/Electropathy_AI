import pkg from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { PrismaClient } = pkg;

const connectionString = process.env.DATABASE_URL || process.env.DIRECT_URL;

if (!connectionString) {
  throw new Error('Database connection URL missing in environment variables');
}

export const pgPool = new pg.Pool({
  connectionString,
  max: Number(process.env.PG_POOL_MAX || 25),
  idleTimeoutMillis: Number(process.env.PG_IDLE_TIMEOUT_MS || 30_000),
  connectionTimeoutMillis: Number(process.env.PG_CONNECT_TIMEOUT_MS || 10_000),
});

pgPool.on('error', (err) => {
  console.error(JSON.stringify({ level: 'error', event: 'pg_pool_error', message: err.message }));
});

const adapter = new PrismaPg(pgPool);

export const prisma = new PrismaClient({ adapter });
