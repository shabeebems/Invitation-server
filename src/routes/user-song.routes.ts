import { Router } from "express";
import container from "../config/inversify.config";
import TYPES from "../constants/types";
import type IUserSongController from "../controllers/interfaces/user-song-controller.interface";
import asyncHandler from "../middlewares/async.middleware";
import requireClientOrigin from "../middlewares/require-client-origin.middleware";
import requireUser from "../middlewares/require-user.middleware";
import { uploadAudioMiddleware } from "../middlewares/upload.middleware";

const userSongController = container.get<IUserSongController>(TYPES.IUserSongController);
const userSongRouter = Router();

userSongRouter.get(
  "/mine",
  requireUser,
  asyncHandler((req, res) => userSongController.getMine(req, res))
);

userSongRouter.post(
  "/",
  requireClientOrigin,
  requireUser,
  uploadAudioMiddleware,
  asyncHandler((req, res) => userSongController.upsert(req, res))
);

userSongRouter.delete(
  "/:id",
  requireClientOrigin,
  requireUser,
  asyncHandler((req, res) => userSongController.remove(req, res))
);

export default userSongRouter;
