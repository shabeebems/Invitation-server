import { AuthSession, RequestMeta } from "./auth-service.interface";
import { GoogleAuthInput } from "./google-identity.interface";

export default interface IGoogleAuthService {
  login(input: GoogleAuthInput, meta: RequestMeta): Promise<AuthSession>;
}
