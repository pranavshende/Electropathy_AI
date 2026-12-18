import { Router } from 'express';
import { authController } from '../controllers/authController.js';
import { authenticate } from '../middlewares/authMiddleware.js';
import { loginLimiter, otpRequestLimiter, otpVerifyLimiter } from '../middlewares/rateLimiter.js';

const router = Router();

// Clinical Doctor & Admin Password + BlackSMS 2FA Authentication
router.post('/login', loginLimiter, (req, res) => authController.loginWithPassword(req, res));
router.post('/verify-2fa', otpVerifyLimiter, (req, res) => authController.verify2fa(req, res));
router.post('/resend-2fa', otpRequestLimiter, (req, res) => authController.resend2fa(req, res));
router.post('/refresh', (req, res) => authController.refresh(req, res));
router.post('/complete-password-reset', otpVerifyLimiter, (req, res) => authController.completePasswordReset(req, res));

// Discontinued public patient OTP registration & patient password reset routes (410 Gone)
router.post('/send-otp', (req, res) => authController.discontinuedPatientEndpoint(req, res));
router.post('/verify-otp', (req, res) => authController.discontinuedPatientEndpoint(req, res));
router.post('/reset-password', (req, res) => authController.discontinuedPatientEndpoint(req, res));

// Protected routes (require valid clinical JWT)
router.post('/profile', authenticate, (req, res) => authController.updateProfile(req, res));
router.post('/change-password', authenticate, (req, res) => authController.changePassword(req, res));
router.post('/device-token', authenticate, (req, res) => authController.registerDeviceToken(req, res));
router.get('/me', authenticate, (req, res) => authController.getMe(req, res));
router.post('/logout', (req, res) => authController.logout(req as any, res));

export default router;
