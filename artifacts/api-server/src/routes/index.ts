import { Router, type IRouter } from "express";
import healthRouter from "./health";
import catalogRouter from "./catalog";
import storageRouter from "./storage";
import communityRouter from "./community";
<<<<<<< HEAD
=======
import gameNightsRouter from "./gameNights";
>>>>>>> a665515c5bf8e581e4c8c9ec5c4933af6cc5be33

const router: IRouter = Router();

router.use(healthRouter);
router.use(catalogRouter);
router.use(storageRouter);
router.use(communityRouter);
<<<<<<< HEAD
=======
router.use(gameNightsRouter);
>>>>>>> a665515c5bf8e581e4c8c9ec5c4933af6cc5be33

export default router;
