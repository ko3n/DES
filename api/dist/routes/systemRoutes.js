import { Router } from "express";
import { SystemController } from "../controllers/systemController";
const systemRouter = Router();
systemRouter.get("/health", SystemController.health);
export default systemRouter;
