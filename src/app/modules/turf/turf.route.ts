import { Router } from 'express';
import authGuard from '../../middlewares/authGuard';
import validateRequest from '../../middlewares/validateRequest';
import { TurfController } from './turf.controller';
import { TurfValidation } from './turf.validation';

const router = Router();

router.get('/', validateRequest(TurfValidation.getTurfsQuerySchema), TurfController.getAllTurfs);

// Register /my before /:id so Express does not treat "my" as a turf UUID param.
router.get(
  '/my',
  authGuard('OWNER', 'ADMIN'),
  validateRequest(TurfValidation.getTurfsQuerySchema),
  TurfController.getMyTurfs,
);

router.get('/:id', validateRequest(TurfValidation.turfIdParamSchema), TurfController.getTurfById);

router.post(
  '/',
  authGuard('OWNER', 'ADMIN'),
  validateRequest(TurfValidation.createTurfSchema),
  TurfController.createTurf,
);

router.patch(
  '/:id',
  authGuard('OWNER', 'ADMIN'),
  validateRequest(TurfValidation.updateTurfSchema),
  TurfController.updateTurf,
);

router.delete(
  '/:id',
  authGuard('OWNER', 'ADMIN'),
  validateRequest(TurfValidation.turfIdParamSchema),
  TurfController.deleteTurf,
);

export const TurfRoutes = router;
