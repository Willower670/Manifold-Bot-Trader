import { Router, type IRouter } from "express";
import healthRouter from "./health";
import manifoldRouter from "./manifold";

const router: IRouter = Router();

router.use(healthRouter);
router.use(manifoldRouter);

export default router;
