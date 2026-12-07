import type { IUserSong } from "../../models/user-song.model";

export default interface IUserSongRepository {
  findById(id: string): Promise<IUserSong | null>;
  findByWork(workId: string): Promise<IUserSong | null>;
  create(data: {
    userId: string;
    workId: string;
    title: string;
    url: string;
    publicId: string;
    durationMs?: number;
  }): Promise<IUserSong>;
  update(
    id: string,
    data: Partial<{
      title: string;
      url: string;
      publicId: string;
      durationMs: number;
      userId: string;
    }>
  ): Promise<IUserSong | null>;
  delete(id: string): Promise<boolean>;
}
