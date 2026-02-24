import { Router } from "express";
import { CourseController } from "../controllers/courseController";
const courseRouter = Router();
courseRouter.get("/", CourseController.list);
export default courseRouter;
