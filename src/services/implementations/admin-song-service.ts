import { inject, injectable } from "inversify";
import { BadRequestError, NotFoundError } from "../../common/errors";
import { guard } from "../../common/helpers/guard";
import {
  ADMIN_SONG_AUDIO_FOLDER,
  deleteCloudinaryImage,
  uploadAudioBuffer,
} from "../../config/cloudinary";
import TYPES from "../../constants/types";
import { toAdminSongJson } from "../../mappers/admin-song.mapper";
import type IAdminSongRepository from "../../repositories/interfaces/admin-song-repository.interface";
import { parseBoolean } from "../../utils/parseBoolean";
import type IAdminSongService from "../interfaces/admin-song-service.interface";
import type { AdminSongWriteInput } from "../interfaces/admin-song-service.interface";

@injectable()
export default class AdminSongService implements IAdminSongService {
  constructor(
    @inject(TYPES.IAdminSongRepository) private readonly adminSongs: IAdminSongRepository
  ) {}

  async list(options?: { includeInactive?: boolean }) {
    return guard("Could not load songs", async () => {
      const songs = options?.includeInactive
        ? await this.adminSongs.findAll()
        : await this.adminSongs.findActive();
      return songs.map(toAdminSongJson);
    });
  }

  async create(input: AdminSongWriteInput) {
    return guard("Could not create song", async () => {
      const title = String(input.title || "").trim();
      if (!title) {
        throw new BadRequestError("Title is required");
      }
      if (!input.file) {
        throw new BadRequestError("Audio file is required");
      }

      const uploaded = await uploadAudioBuffer(input.file, ADMIN_SONG_AUDIO_FOLDER);
      const song = await this.adminSongs.create({
        title,
        url: uploaded.url,
        publicId: uploaded.publicId,
        durationMs: uploaded.durationMs,
        isActive: parseBoolean(input.isActive, true),
      });

      return toAdminSongJson(song);
    });
  }

  async update(id: string, input: AdminSongWriteInput) {
    return guard("Could not update song", async () => {
      if (!id) {
        throw new BadRequestError("Song id is required");
      }

      const existing = await this.adminSongs.findById(id);
      if (!existing) {
        throw new NotFoundError("Song not found");
      }

      const title = String(input.title ?? existing.title).trim();
      if (!title) {
        throw new BadRequestError("Title is required");
      }

      const payload: {
        title: string;
        isActive: boolean;
        url?: string;
        publicId?: string;
        durationMs?: number;
      } = {
        title,
        isActive: parseBoolean(input.isActive, existing.isActive),
      };

      if (input.file) {
        const uploaded = await uploadAudioBuffer(input.file, ADMIN_SONG_AUDIO_FOLDER);
        payload.url = uploaded.url;
        payload.publicId = uploaded.publicId;
        payload.durationMs = uploaded.durationMs;
        if (existing.publicId && existing.publicId !== uploaded.publicId) {
          await deleteCloudinaryImage(existing.publicId);
        }
      }

      const song = await this.adminSongs.update(id, payload);
      return toAdminSongJson(song!);
    });
  }

  async remove(id: string) {
    return guard("Could not delete song", async () => {
      if (!id) {
        throw new BadRequestError("Song id is required");
      }

      const existing = await this.adminSongs.findById(id);
      if (!existing) {
        throw new NotFoundError("Song not found");
      }

      await this.adminSongs.delete(id);
      await deleteCloudinaryImage(existing.publicId);
    });
  }
}
