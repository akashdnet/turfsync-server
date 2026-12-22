import { Router } from 'express';
import authGuard from '../../middlewares/authGuard';
import { DashboardController } from './dashboard.controller';

const router = Router();

router.get('/stats', authGuard('PLAYER', 'OWNER', 'ADMIN'), DashboardController.getDashboardStats);
router.get('/payments', authGuard('ADMIN'), DashboardController.getAdminPayments);

export const DashboardRoutes = router;
