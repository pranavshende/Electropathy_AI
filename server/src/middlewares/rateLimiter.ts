import type { Request, Response } from 'express';
import rateLimit, { ipKeyGenerator, type Options } from 'express-rate-limit';

const isProduction = process.env.NODE_ENV === 'production';

function getClientIpKey(req: Request): string {
  const cfHeader = req.headers['cf-connecting-ip'];
  const cfIp = typeof cfHeader === 'string' ? (cfHeader.split(',')[0] ?? '').trim() : '';
  const rawIp = cfIp || req.ip || req.socket.remoteAddress || 'unknown';
  return ipKeyGenerator(rawIp);
}

function jsonRateLimitHandler(message: string) {
  return (_req: Request, res: Response, _next: unknown, options: Options) => {
    const retryAfterSeconds = Math.ceil(options.windowMs / 1000);
    res.status(options.statusCode || 429).json({
      success: false,
      message,
      retryAfterSeconds,
    });
  };
}

// Brute-force protection on Doctor & Admin password login (15 failed attempts / 15 min per IP + identifier)
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isProduction ? 15 : 50,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => {
    const id = (req.body?.identifier || req.body?.email || req.body?.mobileNumber || '')
      .toString()
      .trim()
      .toLowerCase();
    return `${getClientIpKey(req)}:${id || 'anon'}`;
  },
  message: {
    success: false,
    message: 'Too many login attempts. Please wait a few minutes and try again.',
  },
  handler: jsonRateLimitHandler('Too many login attempts. Please wait a few minutes and try again.'),
  standardHeaders: true,
  legacyHeaders: false,
});

// Rate limit 2FA OTP dispatch
export const otpRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isProduction ? 15 : 50,
  keyGenerator: (req) => getClientIpKey(req),
  message: {
    success: false,
    message: 'Too many 2FA OTP requests from this network. Please try again later.',
  },
  handler: jsonRateLimitHandler('Too many 2FA OTP requests from this network. Please try again later.'),
  standardHeaders: true,
  legacyHeaders: false,
});

// Rate limit 2FA OTP verification attempts
export const otpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isProduction ? 15 : 50,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => getClientIpKey(req),
  message: {
    success: false,
    message: 'Too many verification attempts. Please try again later.',
  },
  handler: jsonRateLimitHandler('Too many verification attempts. Please try again later.'),
  standardHeaders: true,
  legacyHeaders: false,
});
