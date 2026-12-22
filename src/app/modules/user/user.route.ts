import { Router } from 'express';
import authGuard from '../../middlewares/authGuard';
import validateRequest from '../../middlewares/validateRequest';
import { UserController } from './user.controller';
import { UserValidation } from './user.validation';

const router = Router();

router.get(
  '/',
  authGuard('ADMIN'),
  validateRequest(UserValidation.getUsersQuerySchema),
  UserController.getAllUsers,
);

router.patch(
  '/:id/role',
  authGuard('ADMIN'),
  validateRequest(UserValidation.updateUserRoleSchema),
  UserController.updateUserRole,
);

router.patch(
  '/:id/status',
  authGuard('ADMIN'),
  validateRequest(UserValidation.updateUserStatusSchema),
  UserController.updateUserStatus,
);

router.delete(
  '/:id',
  authGuard('ADMIN'),
  validateRequest(UserValidation.userIdParamSchema),
  UserController.softDeleteUser,
);

export const UserRoutes = router;
