import type { IAdminSong } from "../../models/admin-song.model";

export default interface IAdminSongRepository {
  findAll(): Promise<IAdminSong[]>;
  findActive(): Promise<IAdminSong[]>;
  findById(id: string): Promise<IAdminSong | null>;
  create(data: {
    title: string;
    url: string;
    publicId: string;
    durationMs?: number;
    isActive?: boolean;
  }): Promise<IAdminSong>;
  update(
    id: string,
    data: Partial<{
      title: string;
      url: string;
      publicId: string;
      durationMs: number;
      isActive: boolean;
    }>
  ): Promise<IAdminSong | null>;
  delete(id: string): Promise<boolean>;
}
