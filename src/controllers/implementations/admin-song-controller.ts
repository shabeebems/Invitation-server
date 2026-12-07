import { Request, Response } from "express";
import { inject, injectable } from "inversify";
import TYPES from "../../constants/types";
import { AuthLocals } from "../../middlewares/require-user.middleware";
import type IAdminSongService from "../../services/interfaces/admin-song-service.interface";
import type IAdminSongController from "../interfaces/admin-song-controller.interface";

@injectable()
export default class AdminSongController implements IAdminSongController {
  constructor(
    @inject(TYPES.IAdminSongService) private readonly adminSongService: IAdminSongService
  ) {}

  async list(_req: Request, res: Response): Promise<void> {
    const auth = res.locals.auth as AuthLocals | undefined;
    const songs = await this.adminSongService.list({
      includeInactive: auth?.role === "admin",
    });

    res.status(200).json({
      success: true,
      songs,
    });
  }

  async create(req: Request, res: Response): Promise<void> {
    const song = await this.adminSongService.create({
      title: req.body?.title,
      isActive: req.body?.isActive,
      file: req.file,
    });

    res.status(201).json({
      success: true,
      song,
    });
  }

  async update(req: Request, res: Response): Promise<void> {
    const song = await this.adminSongService.update(String(req.params.id || ""), {
      title: req.body?.title,
      isActive: req.body?.isActive,
      file: req.file,
    });

    res.status(200).json({
      success: true,
      song,
    });
  }

  async remove(req: Request, res: Response): Promise<void> {
    await this.adminSongService.remove(String(req.params.id || ""));
    res.status(200).json({
      success: true,
    });
  }
}
