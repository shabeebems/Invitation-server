import { injectable } from "inversify";
import { AdminSongModel, type IAdminSong } from "../../models/admin-song.model";
import type IAdminSongRepository from "../interfaces/admin-song-repository.interface";

@injectable()
export default class AdminSongRepository implements IAdminSongRepository {
  findAll(): Promise<IAdminSong[]> {
    return AdminSongModel.find().sort({ createdAt: -1 });
  }

  findActive(): Promise<IAdminSong[]> {
    return AdminSongModel.find({ isActive: true }).sort({ createdAt: -1 });
  }

  findById(id: string): Promise<IAdminSong | null> {
    return AdminSongModel.findById(id);
  }

  create(data: {
    title: string;
    url: string;
    publicId: string;
    durationMs?: number;
    isActive?: boolean;
  }): Promise<IAdminSong> {
    return AdminSongModel.create(data);
  }

  update(
    id: string,
    data: Partial<{
      title: string;
      url: string;
      publicId: string;
      durationMs: number;
      isActive: boolean;
    }>
  ): Promise<IAdminSong | null> {
    return AdminSongModel.findByIdAndUpdate(id, data, { new: true, runValidators: true });
  }

  async delete(id: string): Promise<boolean> {
    const result = await AdminSongModel.findByIdAndDelete(id);
    return Boolean(result);
  }
}
