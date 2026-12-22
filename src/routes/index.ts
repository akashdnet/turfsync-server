import { Router } from 'express';

interface ModuleRoute {
  path: string;
  route: Router;
}

const router = Router();

const moduleRoutes: ModuleRoute[] = [];

moduleRoutes.forEach(({ path, route }) => {
  router.use(path, route);
});

export default router;
