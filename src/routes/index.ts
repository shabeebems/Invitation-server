import { Router } from "express";
import authRouter from "./auth.routes";
import dashboardRouter from "./dashboard.routes";
import categoryRouter from "./category.routes";
import templateRouter from "./template.routes";
import themeRouter from "./theme.routes";
import adminSongRouter from "./admin-song.routes";
import userSongRouter from "./user-song.routes";
import workRouter from "./work.routes";
import userRouter from "./user.routes";
import paymentRouter from "./payment.routes";

const router = Router();

router.use("/auth", authRouter);
router.use("/dashboard", dashboardRouter);
router.use("/categories", categoryRouter);
router.use("/templates", templateRouter);
router.use("/themes", themeRouter);
router.use("/admin-songs", adminSongRouter);
router.use("/user-songs", userSongRouter);
router.use("/works", workRouter);
router.use("/users", userRouter);
router.use("/payments", paymentRouter);

export default router;
