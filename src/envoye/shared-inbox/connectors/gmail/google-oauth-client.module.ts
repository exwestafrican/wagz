import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';

const GoogleOAuth2ClientProvider = {
  provide: OAuth2Client,
  inject: [ConfigService],
  useFactory: (configService: ConfigService) => {
    return new OAuth2Client({
      clientId: configService
        .getOrThrow<string>('GOOGLE_OAUTH_CLIENT_ID')
        .trim(),
      clientSecret: configService
        .getOrThrow<string>('GOOGLE_OAUTH_CLIENT_SECRET')
        .trim(),
      redirectUri: configService
        .getOrThrow<string>('GOOGLE_OAUTH_REDIRECT_URI')
        .trim(),
    });
  },
};

@Module({
  imports: [ConfigModule],
  providers: [GoogleOAuth2ClientProvider],
  exports: [OAuth2Client],
})
export class GoogleOAuthClientModule {}
