import { Router } from 'express';
import authGuard from '../../middlewares/authGuard';
import validateRequest from '../../middlewares/validateRequest';
import { DashboardController } from './dashboard.controller';
import { DashboardValidation } from './dashboard.validation';

const router = Router();

router.get('/stats', authGuard('PLAYER', 'OWNER', 'ADMIN'), DashboardController.getDashboardStats);
router.get(
  '/payments',
  authGuard('ADMIN'),
  validateRequest(DashboardValidation.getPaymentsQuerySchema),
  DashboardController.getAdminPayments,
);

export const DashboardRoutes = router;
