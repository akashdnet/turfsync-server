import { Router } from 'express';
import { AuthRoutes } from '../app/modules/auth/auth.route';
import { BookingRoutes } from '../app/modules/booking/booking.route';
import { DashboardRoutes } from '../app/modules/dashboard/dashboard.route';
import { TurfRoutes } from '../app/modules/turf/turf.route';
import { UserRoutes } from '../app/modules/user/user.route';

interface ModuleRoute {
  path: string;
  route: Router;
}

const router = Router();

const moduleRoutes: ModuleRoute[] = [
  {
    path: '/auth',
    route: AuthRoutes,
  },
  {
    path: '/users',
    route: UserRoutes,
  },
  {
    path: '/turfs',
    route: TurfRoutes,
  },
  {
    path: '/bookings',
    route: BookingRoutes,
  },
  {
    path: '/dashboard',
    route: DashboardRoutes,
  },
];

moduleRoutes.forEach(({ path, route }) => {
  router.use(path, route);
});

export default router;
