import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from './authMiddleware.js';

/**
 * Strictly restricts clinical routes to verified Doctors only.
 * Operational Admins without a verified clinical Doctor role receive 403 Forbidden (ADMIN-03).
 */
export const requireDoctor = (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void => {
  if (!req.user) {
    res.status(401).json({
      success: false,
      message: 'Authentication required.',
    });
    return;
  }

  const isDoctorRole = req.user.role === 'doctor' || req.user.role === 'practitioner';
  if (!isDoctorRole) {
    res.status(403).json({
      success: false,
      message: 'Forbidden. Verified Doctor privileges required to access clinical records.',
    });
    return;
  }

  if (!req.user.doctorProfile) {
    res.status(403).json({
      success: false,
      message: 'Doctor clinical profile is missing. Contact an administrator to provision your profile.',
    });
    return;
  }

  if (req.user.doctorProfile.verificationStatus !== 'verified') {
    res.status(403).json({
      success: false,
      message: `Doctor account status is "${req.user.doctorProfile.verificationStatus}". Administrator verification is required.`,
    });
    return;
  }

  next();
};
