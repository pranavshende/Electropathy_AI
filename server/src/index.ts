import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import authRoutes from './routes/authRoutes.js';
import patientRoutes from './routes/patientRoutes.js';
import conversationRoutes from './routes/conversationRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import doctorRoutes from './routes/doctorRoutes.js';
import { prisma } from './db/prisma.js';
import { dbCircuitBreaker } from './db/circuitBreaker.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

const defaultOrigins = [
  'http://localhost:5173',
  'http://localhost:4173',
  'http://localhost:3000',
  'https://electropathy-ai.onrender.com',
];
const configuredOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
const allowedOrigins = configuredOrigins.length > 0 ? configuredOrigins : defaultOrigins;

// Security & Parsing Middlewares
app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error(`Origin ${origin} not allowed by CORS`));
      }
    },
    credentials: true,
  })
);
app.use(express.json());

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

// Health check endpoint
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'Electropathy AI Clinical CDSS API',
    mode: 'doctor_admin_only',
    smsProvider: process.env.SMS_PROVIDER || 'blacksms',
    timestamp: new Date().toISOString(),
  });
});

app.listen(Number(PORT), '0.0.0.0', () => {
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
