import { Router, Request, Response } from 'express';

const router = Router();

// All patient-facing conversation routes are discontinued (410 Gone)
router.use((_req: Request, res: Response) => {
  res.status(410).json({
    success: false,
    message: 'Patient conversation endpoints have been discontinued. Authorized clinicians must use /api/doctor/* endpoints.',
  });
});

export default router;
