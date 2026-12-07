import { Schema, model, Document, Types } from "mongoose";

export interface IUserSong extends Document {
  userId: Types.ObjectId;
  workId: Types.ObjectId;
  title: string;
  url: string;
  publicId: string;
  durationMs: number;
  createdAt: Date;
  updatedAt: Date;
}

const userSongSchema = new Schema<IUserSong>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    workId: {
      type: Schema.Types.ObjectId,
      ref: "Work",
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    url: {
      type: String,
      required: true,
      trim: true,
    },
    publicId: {
      type: String,
      required: true,
      trim: true,
    },
    durationMs: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true }
);

/** One custom upload per invitation work. */
userSongSchema.index({ workId: 1 }, { unique: true });

export const UserSongModel = model<IUserSong>("UserSong", userSongSchema, "user_songs");
