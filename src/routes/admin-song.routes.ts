import { Router } from "express";
import container from "../config/inversify.config";
import TYPES from "../constants/types";
import type IAdminSongController from "../controllers/interfaces/admin-song-controller.interface";
import asyncHandler from "../middlewares/async.middleware";
import optionalUser from "../middlewares/optional-user.middleware";
import requireAdmin from "../middlewares/require-admin.middleware";
import requireClientOrigin from "../middlewares/require-client-origin.middleware";
import { optionalAudioMiddleware, uploadAudioMiddleware } from "../middlewares/upload.middleware";

const adminSongController = container.get<IAdminSongController>(TYPES.IAdminSongController);
const adminSongRouter = Router();

adminSongRouter.get(
  "/",
  optionalUser,
  asyncHandler((req, res) => adminSongController.list(req, res))
);

adminSongRouter.post(
  "/",
  requireClientOrigin,
  requireAdmin,
  uploadAudioMiddleware,
  asyncHandler((req, res) => adminSongController.create(req, res))
);

adminSongRouter.put(
  "/:id",
  requireClientOrigin,
  requireAdmin,
  optionalAudioMiddleware,
  asyncHandler((req, res) => adminSongController.update(req, res))
);

adminSongRouter.delete(
  "/:id",
  requireClientOrigin,
  requireAdmin,
  asyncHandler((req, res) => adminSongController.remove(req, res))
);

export default adminSongRouter;
