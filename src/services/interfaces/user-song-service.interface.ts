import type { UserSongJson } from "../../mappers/user-song.mapper";

export type UserSongUpsertInput = {
  userId: string;
  role: "customer" | "admin";
  workId: string;
  title?: string;
  file?: Express.Multer.File;
};

export default interface IUserSongService {
  getMine(
    userId: string,
    workId: string,
    role: "customer" | "admin"
  ): Promise<UserSongJson | null>;
  upsert(input: UserSongUpsertInput): Promise<UserSongJson>;
  remove(id: string, userId: string, role: "customer" | "admin"): Promise<void>;
}
