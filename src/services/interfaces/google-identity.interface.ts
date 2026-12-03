export type GoogleAuthInput = {
  credential?: string;
  code?: string;
};

export type GoogleIdentity = {
  providerAccountId: string;
  email: string;
  emailVerified: boolean;
  name: string;
};

export default interface IGoogleIdentityProvider {
  verify(input: GoogleAuthInput): Promise<GoogleIdentity>;
}
