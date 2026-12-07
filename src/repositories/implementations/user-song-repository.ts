import { injectable } from "inversify";
import { UserSongModel, type IUserSong } from "../../models/user-song.model";
import type IUserSongRepository from "../interfaces/user-song-repository.interface";

@injectable()
export default class UserSongRepository implements IUserSongRepository {
  findById(id: string): Promise<IUserSong | null> {
    return UserSongModel.findById(id);
  }

  findByWork(workId: string): Promise<IUserSong | null> {
    return UserSongModel.findOne({ workId });
  }

  create(data: {
    userId: string;
    workId: string;
    title: string;
    url: string;
    publicId: string;
    durationMs?: number;
  }): Promise<IUserSong> {
    return UserSongModel.create(data);
  }

  update(
    id: string,
    data: Partial<{
      title: string;
      url: string;
      publicId: string;
      durationMs: number;
      userId: string;
    }>
  ): Promise<IUserSong | null> {
    return UserSongModel.findByIdAndUpdate(id, data, { new: true, runValidators: true });
  }

  async delete(id: string): Promise<boolean> {
    const result = await UserSongModel.findByIdAndDelete(id);
    return Boolean(result);
  }
}
