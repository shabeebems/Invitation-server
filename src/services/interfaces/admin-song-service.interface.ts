import type { AdminSongJson } from "../../mappers/admin-song.mapper";

export type AdminSongWriteInput = {
  title?: string;
  isActive?: string | boolean;
  file?: Express.Multer.File;
};

export default interface IAdminSongService {
  list(options?: { includeInactive?: boolean }): Promise<AdminSongJson[]>;
  create(input: AdminSongWriteInput): Promise<AdminSongJson>;
  update(id: string, input: AdminSongWriteInput): Promise<AdminSongJson>;
  remove(id: string): Promise<void>;
}
