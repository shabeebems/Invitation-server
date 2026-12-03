import { injectable } from "inversify";
import { OAuth2Client } from "google-auth-library";
import { BadRequestError, UnauthorizedError } from "../../common/errors";
import IGoogleIdentityProvider, {
  GoogleAuthInput,
  GoogleIdentity,
} from "../interfaces/google-identity.interface";

@injectable()
export default class GoogleIdentityProvider implements IGoogleIdentityProvider {
  async verify(input: GoogleAuthInput): Promise<GoogleIdentity> {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();

    if (!clientId) {
      throw new BadRequestError("Google sign-in is not configured");
    }

    const code = input.code?.trim();
    const credential = input.credential?.trim();

    if (!code && !credential) {
      throw new BadRequestError("Google sign-in credential is required");
    }

    try {
      let idToken = credential;
      let client: OAuth2Client;

      if (code) {
        const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
        if (!clientSecret) {
          throw new BadRequestError("Google sign-in is not configured");
        }

        client = new OAuth2Client(clientId, clientSecret, "postmessage");
        const { tokens } = await client.getToken(code);
        idToken = tokens.id_token || undefined;
      } else {
        client = new OAuth2Client(clientId);
      }

      if (!idToken) {
        throw new UnauthorizedError("Google sign-in could not be verified");
      }

      const ticket = await client.verifyIdToken({ idToken, audience: clientId });
      const payload = ticket.getPayload();

      if (!payload?.sub || !payload.email) {
        throw new UnauthorizedError("Google sign-in could not be verified");
      }

      return {
        providerAccountId: payload.sub,
        email: payload.email.toLowerCase(),
        emailVerified: Boolean(payload.email_verified),
        name: payload.name || payload.email,
      };
    } catch (error) {
      if (error instanceof UnauthorizedError || error instanceof BadRequestError) {
        throw error;
      }

      throw new UnauthorizedError("Google sign-in could not be verified");
    }
  }
}
