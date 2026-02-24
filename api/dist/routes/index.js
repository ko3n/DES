import { Router } from "express";
import courseRouter from "./courseRoutes";
import systemRouter from "./systemRoutes";
const router = Router();
router.use("/courses", courseRouter);
router.use("/", systemRouter);
export default router;
