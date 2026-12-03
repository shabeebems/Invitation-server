import { createHash } from "crypto";
import { Request, RequestHandler, Response, Router } from "express";
import container from "../config/inversify.config";
import TYPES from "../constants/types";
import AccountSecurityController from "../controllers/implementations/account-security-controller";
import AuthController from "../controllers/implementations/auth-controller";
import GoogleAuthController from "../controllers/implementations/google-auth-controller";
import SessionController from "../controllers/implementations/session-controller";
import { refreshCookie } from "../common/http/auth-cookies";
import asyncHandler from "../middlewares/async.middleware";
import authOrigin from "../middlewares/auth-origin.middleware";
import { rateLimit } from "../middlewares/rate-limit.middleware";
import requireUser from "../middlewares/require-user.middleware";

const auth = container.get<AuthController>(TYPES.IAuthController);
const google = container.get<GoogleAuthController>(TYPES.IGoogleAuthController);
const security = container.get<AccountSecurityController>(TYPES.IAccountSecurityController);
const sessions = container.get<SessionController>(TYPES.ISessionController);
const authRouter = Router();
const quarterHour = 15 * 60 * 1000;
const hour = 60 * 60 * 1000;

/**
 * Guests (no refresh cookie) call /refresh on every public page just to learn they are signed out.
 * Answer those without touching the rate limit, otherwise they use up the shared per-IP budget
 * that signed-in users need to stay logged in.
 */
const answerGuestRefresh: RequestHandler = (req, res, next) => {
  if (refreshCookie(req.headers.cookie)) {
    next();
    return;
  }

  res.status(200).json({ success: false });
};

/**
 * Per-account login limit. Many people on one mobile/office network share an IP, so the
 * IP limit alone would lock out unrelated users. Brute-force protection is per account instead.
 */
function accountOf(req: Request): string | undefined {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  if (!email) {
    return undefined;
  }

  return `account:${createHash("sha256").update(email).digest("hex")}`;
}

authRouter.use(authOrigin);
authRouter.post("/signup", rateLimit("signup", 10, hour), asyncHandler((req, res) => auth.signup(req, res)));
authRouter.post(
  "/login",
  rateLimit("login", 100, quarterHour),
  rateLimit("login-account", 10, quarterHour, (req: Request, _res: Response) => accountOf(req)),
  asyncHandler((req, res) => auth.login(req, res))
);
authRouter.post("/google", rateLimit("google", 20, quarterHour), asyncHandler((req, res) => google.login(req, res)));
authRouter.post(
  "/refresh",
  answerGuestRefresh,
  rateLimit("refresh", 300, quarterHour),
  asyncHandler((req, res) => auth.refresh(req, res))
);
authRouter.post("/logout", asyncHandler((req, res) => auth.logout(req, res)));
authRouter.get("/me", asyncHandler((req, res) => auth.me(req, res)));
authRouter.post(
  "/forgot-password",
  rateLimit("forgot", 10, hour),
  asyncHandler((req, res) => security.forgotPassword(req, res))
);
authRouter.post(
  "/reset-password",
  rateLimit("reset", 10, hour),
  asyncHandler((req, res) => security.resetPassword(req, res))
);
authRouter.post(
  "/verify-email",
  rateLimit("verify", 10, hour),
  asyncHandler((req, res) => security.verifyEmail(req, res))
);
authRouter.post(
  "/resend-verification",
  rateLimit("resend", 5, hour),
  asyncHandler((req, res) => security.resendVerification(req, res))
);
authRouter.post(
  "/change-password",
  requireUser,
  rateLimit("change-password", 10, hour),
  asyncHandler((req, res) => security.changePassword(req, res))
);
authRouter.get("/sessions", requireUser, asyncHandler((req, res) => sessions.list(req, res)));
authRouter.delete("/sessions", requireUser, asyncHandler((req, res) => sessions.revokeAll(req, res)));
authRouter.delete("/sessions/:sessionId", requireUser, asyncHandler((req, res) => sessions.revoke(req, res)));

export default authRouter;
