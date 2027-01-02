import { ConfigService } from '@nestjs/config';

export type SharedInboxGoogleOAuthConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  encryptionKeyMaterial: string;
};

export function readSharedInboxGoogleOAuthConfig(
  configService: ConfigService,
): SharedInboxGoogleOAuthConfig | null {
  const clientId = configService.get<string>('GOOGLE_OAUTH_CLIENT_ID')?.trim();
  const clientSecret = configService
    .get<string>('GOOGLE_OAUTH_CLIENT_SECRET')
    ?.trim();
  const redirectUri = configService
    .get<string>('GOOGLE_OAUTH_REDIRECT_URI')
    ?.trim();
  const encryptionKeyMaterial = configService
    .get<string>('SHARED_INBOX_ENCRYPTION_KEY')
    ?.trim();

  if (!clientId || !clientSecret || !redirectUri || !encryptionKeyMaterial) {
    return null;
  }

  return {
    clientId,
    clientSecret,
    redirectUri,
    encryptionKeyMaterial,
  };
}
