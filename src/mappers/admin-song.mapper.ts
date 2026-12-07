import type { IAdminSong } from "../models/admin-song.model";

export type AdminSongJson = {
  id: string;
  title: string;
  url: string;
  publicId: string;
  durationMs: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export function toAdminSongJson(song: IAdminSong): AdminSongJson {
  return {
    id: String(song._id),
    title: song.title,
    url: song.url,
    publicId: song.publicId,
    durationMs: song.durationMs || 0,
    isActive: song.isActive,
    createdAt: song.createdAt?.toISOString?.() || undefined,
    updatedAt: song.updatedAt?.toISOString?.() || undefined,
  };
}
