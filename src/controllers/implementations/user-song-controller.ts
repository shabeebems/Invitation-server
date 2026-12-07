import { Request, Response } from "express";
import { inject, injectable } from "inversify";
import TYPES from "../../constants/types";
import { AuthLocals } from "../../middlewares/require-user.middleware";
import type IUserSongService from "../../services/interfaces/user-song-service.interface";
import type IUserSongController from "../interfaces/user-song-controller.interface";

@injectable()
export default class UserSongController implements IUserSongController {
  constructor(
    @inject(TYPES.IUserSongService) private readonly userSongService: IUserSongService
  ) {}

  async getMine(req: Request, res: Response): Promise<void> {
    const auth = res.locals.auth as AuthLocals;
    const song = await this.userSongService.getMine(
      auth.userId,
      String(req.query.workId || ""),
      auth.role
    );

    res.status(200).json({
      success: true,
      song,
    });
  }

  async upsert(req: Request, res: Response): Promise<void> {
    const auth = res.locals.auth as AuthLocals;
    const song = await this.userSongService.upsert({
      userId: auth.userId,
      role: auth.role,
      workId: String(req.body?.workId || ""),
      title: req.body?.title,
      file: req.file,
    });

    res.status(200).json({
      success: true,
      song,
    });
  }

  async remove(req: Request, res: Response): Promise<void> {
    const auth = res.locals.auth as AuthLocals;
    await this.userSongService.remove(String(req.params.id || ""), auth.userId, auth.role);
    res.status(200).json({
      success: true,
    });
  }
}
