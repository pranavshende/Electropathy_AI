import express, { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import cors from 'cors';
import helmet from 'helmet';
import multer from 'multer';
import dotenv from 'dotenv';
import authRoutes from './routes/authRoutes.js';
import patientRoutes from './routes/patientRoutes.js';
import conversationRoutes from './routes/conversationRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import doctorRoutes from './routes/doctorRoutes.js';
import { prisma, pgPool } from './db/prisma.js';
import { dbCircuitBreaker } from './db/circuitBreaker.js';
import { geminiService } from './services/geminiService.js';
import { incrementalGraphService } from './services/graph/incrementalGraphService.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

const defaultOrigins = [
  'http://localhost:5173',
  'http://localhost:4173',
  'http://localhost:3000',
  'capacitor://localhost',
  'http://localhost',
  'https://localhost',
  'https://electropathy-ai.onrender.com',
  'https://electropathyai.pranavshende.online',
  'https://www.electropathyai.pranavshende.online',
];
const normalizeOrigin = (o: string) => o.trim().replace(/\/+$/, '');
const configuredOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map(normalizeOrigin)
  .filter(Boolean);
const allowedOrigins = configuredOrigins.length > 0 ? configuredOrigins : defaultOrigins;

app.disable('x-powered-by');
app.set('trust proxy', 1);

// Correlation ID & non-PHI structured request logging
app.use((req: Request, res: Response, next: NextFunction) => {
  const incomingId = req.headers['x-request-id'];
  const requestId = typeof incomingId === 'string' && incomingId.trim() ? incomingId.trim() : crypto.randomUUID();
  (req as any).requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const startedAt = Date.now();
  res.on('finish', () => {
    if (req.path === '/health' || req.path === '/readyz') return;
    console.log(
      JSON.stringify({
        level: res.statusCode >= 500 ? 'error' : 'info',
        event: 'http_request',
        requestId,
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs: Date.now() - startedAt,
      })
    );
  });
  next();
});

// Security & Parsing Middlewares
const nativeAppOrigins = new Set(['capacitor://localhost', 'http://localhost', 'https://localhost', 'http://localhost:8081']);

const corsOptions: cors.CorsOptions = {
  origin: (origin, callback) => {
    const cleanOrigin = origin ? normalizeOrigin(origin) : '';
    if (!cleanOrigin || allowedOrigins.includes(cleanOrigin) || nativeAppOrigins.has(cleanOrigin)) {
      callback(null, true);
    } else {
      const corsErr: any = new Error(`Origin ${origin} not allowed by CORS`);
      corsErr.statusCode = 403;
      callback(corsErr);
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
  exposedHeaders: ['Content-Disposition', 'X-Request-Id'],
};

app.use(cors(corsOptions));
app.options(/.*/, cors(corsOptions));
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(express.json({ limit: '2mb' }));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/doctor', doctorRoutes);
app.use('/api/patients', patientRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api/admin', adminRoutes);

// Compatibility aliases for direct client routing
app.use('/auth', authRoutes);
app.use('/doctor', doctorRoutes);
app.use('/patients', patientRoutes);
app.use('/conversations', conversationRoutes);
app.use('/admin', adminRoutes);

// Liveness health check
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'Electropathy AI Clinical CDSS API',
    mode: 'doctor_admin_only',
    smsProvider: process.env.SMS_PROVIDER || 'blacksms',
    uptimeSec: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// Live service status check for UI topbar (Backend, Database, RAG Model)
app.get(['/api/status', '/status'], async (_req, res) => {
  const startedAt = Date.now();
  let dbActive = false;
  let dbLatencyMs: number | null = null;
  let indexedChunks = 0;
  let graphEntities = 0;
  let graphRelations = 0;
  let graphCommunities = 0;
  let activeGraphVersion = 1;

  try {
    const dbStart = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    dbLatencyMs = Date.now() - dbStart;
    dbCircuitBreaker.recordSuccess();
    dbActive = true;

    const [ragRows, entCount, relCount, commCount, ver] = await Promise.all([
      prisma.$queryRaw<Array<{ indexedChunks: number }>>`
        SELECT COUNT(*)::int AS "indexedChunks"
        FROM knowledge_chunks
        WHERE "isEnabled" = true
          AND "isApproved" = true
          AND "reviewStatus" = 'verified'
          AND embedding IS NOT NULL
      `,
      prisma.graphEntity.count({ where: { reviewStatus: 'verified' } }).catch(() => 0),
      prisma.graphRelation.count({ where: { reviewStatus: 'verified' } }).catch(() => 0),
      prisma.graphCommunity.count().catch(() => 0),
      incrementalGraphService.getActiveGraphVersion().catch(() => 1),
    ]);
    indexedChunks = Number(ragRows?.[0]?.indexedChunks ?? 0);
    graphEntities = entCount;
    graphRelations = relCount;
    graphCommunities = commCount;
    activeGraphVersion = ver;
  } catch (err: any) {
    dbCircuitBreaker.recordError(err);
    dbActive = false;
  }

  const llmConfigured = geminiService.isConfigured();
  const ragActive = dbActive && indexedChunks > 0 && llmConfigured;

  res.status(200).json({
    success: true,
    timestamp: new Date().toISOString(),
    responseMs: Date.now() - startedAt,
    services: {
      backend: {
        status: 'active',
        uptimeSec: Math.round(process.uptime()),
      },
      database: {
        status: dbActive ? 'active' : 'inactive',
        latencyMs: dbLatencyMs,
        circuitBreaker: dbCircuitBreaker.isDbAvailable() ? 'closed' : 'open',
      },
      ragModel: {
        status: ragActive ? 'active' : 'inactive',
        indexedChunks,
        graphEntities,
        graphRelations,
        graphCommunities,
        activeGraphVersion,
        llmConfigured,
        embeddingModel: 'gemini-embedding-001',
      },
    },
  });
});

// Readiness check (verifies PostgreSQL connectivity & circuit breaker state)
app.get('/readyz', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbCircuitBreaker.recordSuccess();
    res.status(200).json({
      status: 'ready',
      db: 'connected',
      circuitBreaker: dbCircuitBreaker.isDbAvailable() ? 'closed' : 'open',
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    dbCircuitBreaker.recordError(err);
    res.status(503).json({
      status: 'not_ready',
      db: 'unavailable',
      circuitBreaker: dbCircuitBreaker.isDbAvailable() ? 'closed' : 'open',
      timestamp: new Date().toISOString(),
    });
  }
});

// Global error handler — ensures Multer, CORS, JSON parse, and internal errors never leak stack traces
app.use((err: any, req: Request, res: Response, _next: NextFunction) => {
  const requestId = (req as any).requestId;
  let statusCode = err?.statusCode || err?.status || 500;
  let message = 'Internal server error.';

  if (err instanceof multer.MulterError) {
    statusCode = 400;
    message = err.code === 'LIMIT_FILE_SIZE' ? 'Uploaded file exceeds maximum allowed size.' : err.message;
  } else if (err?.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Malformed JSON request payload.';
  } else if (
    err?.message?.includes('not allowed by CORS') ||
    statusCode === 403
  ) {
    statusCode = 403;
    message = 'Origin or resource access forbidden.';
  } else if (
    err?.message?.includes('Only PDF') ||
    err?.message?.includes('Unsupported dataset format') ||
    (statusCode >= 400 && statusCode < 500)
  ) {
    statusCode = statusCode >= 400 && statusCode < 500 ? statusCode : 400;
    message = err.message;
  }

  console.error(
    JSON.stringify({
      level: 'error',
      event: 'http_error',
      requestId,
      method: req.method,
      path: req.path,
      statusCode,
      error: err?.message || 'Unknown error',
    })
  );

  res.status(statusCode).json({
    success: false,
    message,
    requestId,
  });
});

const server = app.listen(Number(PORT), '0.0.0.0', () => {
  console.log(`\n======================================================`);
  console.log(`🚀 Electropathy AI Doctor-CDSS Backend Running!`);
  console.log(`📡 URL: http://0.0.0.0:${PORT}`);
  console.log(`🔐 Clinical Auth API: http://0.0.0.0:${PORT}/api/auth`);
  console.log(`======================================================\n`);

  // Non-blocking database connectivity check on startup
  prisma.$queryRaw`SELECT 1`
    .then(() => {
      dbCircuitBreaker.recordSuccess();
      console.log('✅ PostgreSQL database connection established.');
    })
    .catch((err) => {
      dbCircuitBreaker.recordError(err);
      console.warn('⚠️ Remote PostgreSQL unavailable. Database circuit breaker engaged.');
    });
});

const shutdown = async (signal: string) => {
  console.log(JSON.stringify({ level: 'info', event: 'shutdown_initiated', signal }));
  server.close(async () => {
    try {
      await prisma.$disconnect();
      await pgPool.end();
    } catch {
      // ignore cleanup errors on exit
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
