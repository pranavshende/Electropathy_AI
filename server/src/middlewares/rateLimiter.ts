import rateLimit from 'express-rate-limit';

const isProduction = process.env.NODE_ENV === 'production';

// Brute-force protection on Doctor & Admin password login (10 attempts / 15 min)
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isProduction ? 10 : 50,
  message: {
    success: false,
    message: 'Too many login attempts from this IP. Please try again in 15 minutes.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Rate limit 2FA OTP dispatch
export const otpRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isProduction ? 10 : 50,
  message: {
    success: false,
    message: 'Too many 2FA OTP requests from this network. Please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Rate limit 2FA OTP verification attempts
export const otpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isProduction ? 15 : 50,
  message: {
    success: false,
    message: 'Too many verification attempts. Please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});
