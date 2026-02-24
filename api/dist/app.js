import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import router from "./routes";
import { errorHandler } from "./middleware/errorHandler";
const app = express();
app.use(helmet());
app.use(cors({
    origin: process.env.ALLOWED_ORIGINS?.split(",") ?? "*",
}));
app.use(express.json());
app.use(morgan("dev"));
app.use("/api", router);
app.use(errorHandler);
export default app;
