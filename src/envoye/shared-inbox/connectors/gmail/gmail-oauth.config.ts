import { ConfigService } from '@nestjs/config';

export type GmailOAuthConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
};

export function getGmailOAuthConfig(
  configService: ConfigService,
): GmailOAuthConfig {
  return {
    clientId: configService.getOrThrow<string>('GOOGLE_OAUTH_CLIENT_ID').trim(),
    clientSecret: configService
      .getOrThrow<string>('GOOGLE_OAUTH_CLIENT_SECRET')
      .trim(),
    redirectUri: configService
      .getOrThrow<string>('GOOGLE_OAUTH_REDIRECT_URI')
      .trim(),
  };
}
