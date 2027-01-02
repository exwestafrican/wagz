import { ConfigService } from '@nestjs/config';

export type GmailOAuthConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
};

export function readGmailOAuthConfig(
  configService: ConfigService,
): GmailOAuthConfig | null {
  const clientId = configService.get<string>('GOOGLE_OAUTH_CLIENT_ID')?.trim();
  const clientSecret = configService
    .get<string>('GOOGLE_OAUTH_CLIENT_SECRET')
    ?.trim();
  const redirectUri = configService
    .get<string>('GOOGLE_OAUTH_REDIRECT_URI')
    ?.trim();

  if (!clientId || !clientSecret || !redirectUri) {
    return null;
  }

  return {
    clientId,
    clientSecret,
    redirectUri,
  };
}

export function isGmailConnectConfigured(
  configService: ConfigService,
): boolean {
  const oauthConfig = readGmailOAuthConfig(configService);
  const encryptionKey = configService
    .get<string>('SHARED_INBOX_ENCRYPTION_KEY')
    ?.trim();
  return Boolean(oauthConfig && encryptionKey);
}
