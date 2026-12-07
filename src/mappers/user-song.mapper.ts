import type { IUserSong } from "../models/user-song.model";

export type UserSongJson = {
  id: string;
  userId: string;
  workId: string;
  title: string;
  url: string;
  publicId: string;
  durationMs: number;
  createdAt?: string;
  updatedAt?: string;
};

export function toUserSongJson(song: IUserSong): UserSongJson {
  return {
    id: String(song._id),
    userId: String(song.userId),
    workId: String(song.workId),
    title: song.title,
    url: song.url,
    publicId: song.publicId,
    durationMs: song.durationMs || 0,
    createdAt: song.createdAt?.toISOString?.() || undefined,
    updatedAt: song.updatedAt?.toISOString?.() || undefined,
  };
}
