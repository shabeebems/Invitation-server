import multer from "multer";
import { NextFunction, Request, Response } from "express";
import {
  isAllowedImageBuffer,
  isBlockedImageName,
} from "../common/http/image-bytes";

/** Match Cloudinary Free max image size (10MB). Client compresses further before upload. */
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES },
  fileFilter: (_req, file, cb) => {
    if (isBlockedImageName(file.originalname)) {
      cb(new Error("Only JPEG, PNG, GIF, or WebP images are allowed"));
      return;
    }

    // Do not reject on MIME alone — Windows/Chrome often send empty or octet-stream.
    // Real type is verified from magic bytes after the buffer is available.
    const mime = String(file.mimetype || "").toLowerCase();
    if (mime === "image/svg+xml" || mime === "image/svg") {
      cb(new Error("SVG images are not allowed"));
      return;
    }

    cb(null, true);
  },
}).single("image");

export function uploadImageMiddleware(req: Request, res: Response, next: NextFunction): void {
  imageUpload(req, res, (error) => {
    if (error) {
      const multerError = error as { code?: string; message?: string };
      const message =
        multerError.code === "LIMIT_FILE_SIZE"
          ? "Photo is too large (max 10MB). Try a smaller image."
          : multerError.message || "Could not upload image";
      console.error("[upload]", message);
      res.status(400).json({
        success: false,
        message,
      });
      return;
    }

    if (req.file && !isAllowedImageBuffer(req.file.buffer)) {
      console.error("[upload] bad buffer", {
        mime: req.file.mimetype,
        name: req.file.originalname,
        size: req.file.size,
      });
      res.status(400).json({
        success: false,
        message: "Only JPEG, PNG, GIF, or WebP images are allowed",
      });
      return;
    }

    next();
  });
}

const MAX_AUDIO_BYTES = 15 * 1024 * 1024;

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_AUDIO_BYTES },
  fileFilter: (_req, file, cb) => {
    const mime = String(file.mimetype || "").toLowerCase();
    const name = String(file.originalname || "").toLowerCase();
    const allowedMime =
      mime.startsWith("audio/") ||
      mime === "video/mp4" ||
      mime === "application/octet-stream" ||
      mime === "";
    const allowedExt = /\.(mp3|m4a|aac|wav|ogg|mpeg|mp4)$/i.test(name);

    if (!allowedMime && !allowedExt) {
      cb(new Error("Only MP3, M4A, AAC, WAV, or OGG audio files are allowed"));
      return;
    }

    cb(null, true);
  },
}).single("audio");

function handleAudioUpload(requireFile: boolean) {
  return (req: Request, res: Response, next: NextFunction): void => {
    audioUpload(req, res, (error) => {
      if (error) {
        const multerError = error as { code?: string; message?: string };
        const message =
          multerError.code === "LIMIT_FILE_SIZE"
            ? "Audio is too large (max 15MB). Try a shorter clip."
            : multerError.message || "Could not upload audio";
        console.error("[upload-audio]", message);
        res.status(400).json({
          success: false,
          message,
        });
        return;
      }

      if (requireFile && !req.file) {
        res.status(400).json({
          success: false,
          message: "Audio file is required",
        });
        return;
      }

      next();
    });
  };
}

export const uploadAudioMiddleware = handleAudioUpload(true);
export const optionalAudioMiddleware = handleAudioUpload(false);
