import { Schema, model, Document } from "mongoose";

export interface IAdminSong extends Document {
  title: string;
  url: string;
  publicId: string;
  durationMs: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const adminSongSchema = new Schema<IAdminSong>(
  {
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
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

adminSongSchema.index({ isActive: 1, createdAt: -1 });

export const AdminSongModel = model<IAdminSong>("AdminSong", adminSongSchema, "admin_songs");
