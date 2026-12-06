import { Request, Response, NextFunction } from 'express';
import { tokenService } from '../services/tokenService.js';
import { userService } from '../services/userService.js';
import { User } from '../types/index.js';

export interface AuthenticatedRequest extends Request {
  user?: User;
}

const DISCONTINUED_ROLES = new Set(['patient', 'student', 'researcher']);

export const authenticate = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        success: false,
        message: 'Authentication token missing or invalid.',
      });
      return;
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      res.status(401).json({ success: false, message: 'Invalid bearer token.' });
      return;
    }

    const payload = tokenService.verifyAccessToken(token);

    if (DISCONTINUED_ROLES.has(payload.role)) {
      res.status(403).json({
        success: false,
        message: 'Patient and student access has been discontinued. Authorized clinicians only.',
      });
      return;
    }

    const user = await userService.findById(payload.userId);

    if (!user) {
      res.status(401).json({ success: false, message: 'User not found or session invalid.' });
      return;
    }

    if (DISCONTINUED_ROLES.has(user.role) || user.accountStatus === 'decommissioned_patient_account') {
      res.status(403).json({
        success: false,
        message: 'Patient and student access has been discontinued. Authorized clinicians only.',
      });
      return;
    }

    if (!user.isActive || user.accountStatus === 'suspended') {
      res.status(403).json({
        success: false,
        code: 'ACCOUNT_SUSPENDED',
        message: 'Your account has been suspended or deactivated. Please contact an administrator.',
      });
      return;
    }

    if (
      payload.tokenVersion !== undefined &&
      user.tokenVersion !== undefined &&
      payload.tokenVersion !== user.tokenVersion
    ) {
      res.status(401).json({
        success: false,
        code: 'SESSION_REVOKED',
        message: 'Session has been revoked due to security or credential changes. Please sign in again.',
      });
      return;
    }

    req.user = user;
    next();
  } catch {
    res.status(401).json({
      success: false,
      message: 'Session expired or invalid token. Please log in again.',
    });
  }
};
