import { Router } from 'express';
import { patientController } from '../controllers/patientController.js';
import { authenticate } from '../middlewares/authMiddleware.js';
import { requireDoctor } from '../middlewares/doctorMiddleware.js';

const router = Router();

// All clinical patient routes strictly require an authenticated & verified Doctor
router.use(authenticate, requireDoctor);

router.post('/', (req, res) => patientController.createCase(req, res));
router.get('/', (req, res) => patientController.getCases(req, res));
router.get('/:id', (req, res) => patientController.getCaseById(req, res));
router.put('/:id', (req, res) => patientController.updateCase(req, res));

export default router;
