import { inject, injectable } from "inversify";
import { BadRequestError, ForbiddenError, NotFoundError } from "../../common/errors";
import { guard } from "../../common/helpers/guard";
import {
  deleteCloudinaryImage,
  uploadAudioBuffer,
  USER_SONG_AUDIO_FOLDER,
} from "../../config/cloudinary";
import TYPES from "../../constants/types";
import { toUserSongJson } from "../../mappers/user-song.mapper";
import type IUserSongRepository from "../../repositories/interfaces/user-song-repository.interface";
import type IWorkRepository from "../../repositories/interfaces/work-repository.interface";
import type IUserSongService from "../interfaces/user-song-service.interface";
import type { UserSongUpsertInput } from "../interfaces/user-song-service.interface";

const MAX_AUDIO_BYTES = 15 * 1024 * 1024;

@injectable()
export default class UserSongService implements IUserSongService {
  constructor(
    @inject(TYPES.IUserSongRepository) private readonly userSongs: IUserSongRepository,
    @inject(TYPES.IWorkRepository) private readonly works: IWorkRepository
  ) {}

  async getMine(userId: string, workId: string, role: "customer" | "admin") {
    return guard("Could not load your song", async () => {
      if (!workId) {
        throw new BadRequestError("Work id is required");
      }
      await this.assertWorkAccess(workId, userId, role);
      const song = await this.userSongs.findByWork(workId);
      return song ? toUserSongJson(song) : null;
    });
  }

  async upsert(input: UserSongUpsertInput) {
    return guard("Could not save your song", async () => {
      const workId = String(input.workId || "").trim();
      if (!workId) {
        throw new BadRequestError("Work id is required");
      }
      if (!input.file) {
        throw new BadRequestError("Audio file is required");
      }
      if (input.file.size > MAX_AUDIO_BYTES) {
        throw new BadRequestError("Audio is too large (max 15MB). Try a shorter clip.");
      }

      await this.assertWorkAccess(workId, input.userId, input.role);

      const title =
        String(input.title || "").trim() ||
        String(input.file.originalname || "My song")
          .replace(/\.[^.]+$/, "")
          .trim() ||
        "My song";

      const existing = await this.userSongs.findByWork(workId);
      const uploaded = await uploadAudioBuffer(input.file, USER_SONG_AUDIO_FOLDER);

      if (existing) {
        const previousPublicId = existing.publicId;
        const updated = await this.userSongs.update(String(existing._id), {
          title,
          url: uploaded.url,
          publicId: uploaded.publicId,
          durationMs: uploaded.durationMs,
          userId: input.userId,
        });
        if (previousPublicId && previousPublicId !== uploaded.publicId) {
          await deleteCloudinaryImage(previousPublicId);
        }
        return toUserSongJson(updated!);
      }

      const created = await this.userSongs.create({
        userId: input.userId,
        workId,
        title,
        url: uploaded.url,
        publicId: uploaded.publicId,
        durationMs: uploaded.durationMs,
      });
      return toUserSongJson(created);
    });
  }

  async remove(id: string, userId: string, role: "customer" | "admin") {
    return guard("Could not delete your song", async () => {
      if (!id) {
        throw new BadRequestError("Song id is required");
      }

      const existing = await this.userSongs.findById(id);
      if (!existing) {
        throw new NotFoundError("Song not found");
      }

      await this.assertWorkAccess(String(existing.workId), userId, role);

      await this.userSongs.delete(id);
      await deleteCloudinaryImage(existing.publicId);
    });
  }

  private async assertWorkAccess(
    workId: string,
    userId: string,
    role: "customer" | "admin"
  ) {
    const work = await this.works.findById(workId);
    if (!work) {
      throw new NotFoundError("Invitation not found");
    }
    if (role === "admin") {
      return work;
    }
    if (!work.userId || String(work.userId) !== userId) {
      throw new ForbiddenError("You can only upload music for your own invitation");
    }
    return work;
  }
}
