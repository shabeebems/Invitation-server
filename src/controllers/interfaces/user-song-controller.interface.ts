import type { Request, Response } from "express";

export default interface IUserSongController {
  getMine(req: Request, res: Response): Promise<void>;
  upsert(req: Request, res: Response): Promise<void>;
  remove(req: Request, res: Response): Promise<void>;
}
