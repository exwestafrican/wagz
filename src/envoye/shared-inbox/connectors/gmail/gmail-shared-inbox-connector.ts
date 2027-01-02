import { BadGatewayException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library';
import {
  BuildSharedInboxAuthorizationUrlParams,
  SharedInboxConnector,
  SharedInboxOAuthCodeExchangeResult,
} from '@/envoye/shared-inbox/connectors/shared-inbox-connector';
import {
  GMAIL_READONLY_SCOPE,
  GMAIL_USER_PROFILE_URL,
} from '@/envoye/shared-inbox/connectors/gmail/gmail-shared-inbox-connector.constants';

type GmailOAuthConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
};

type GmailUserProfile = {
  emailAddress: string;
};

export function grantedGmailReadonlyScope(scopeValue: string): boolean {
  return scopeValue.split(/\s+/).includes(GMAIL_READONLY_SCOPE);
}

@Injectable()
export class GmailSharedInboxConnector implements SharedInboxConnector {
  private readonly logger = new Logger(GmailSharedInboxConnector.name);

  constructor(private readonly configService: ConfigService) {}

  private OAuthConfig(): GmailOAuthConfig {
    return {
      clientId: this.configService
        .getOrThrow<string>('GOOGLE_OAUTH_CLIENT_ID')
        .trim(),
      clientSecret: this.configService
        .getOrThrow<string>('GOOGLE_OAUTH_CLIENT_SECRET')
        .trim(),
      redirectUri: this.configService
        .getOrThrow<string>('GOOGLE_OAUTH_REDIRECT_URI')
        .trim(),
    };
  }

  private createOAuth2Client(): OAuth2Client {
    const oauthConfig = this.OAuthConfig();
    return new OAuth2Client({
      clientId: oauthConfig.clientId,
      clientSecret: oauthConfig.clientSecret,
      redirectUri: oauthConfig.redirectUri,
    });
  }

  buildAuthorizationUrl(
    params: BuildSharedInboxAuthorizationUrlParams,
  ): string {
    return this.createOAuth2Client().generateAuthUrl({
      access_type: 'offline',
      prompt: 'consent',
      scope: GMAIL_READONLY_SCOPE,
      state: params.state,
      login_hint: params.loginHint,
      code_challenge: params.codeChallenge,
      code_challenge_method: CodeChallengeMethod.S256,
    });
  }

  async exchangeAuthorizationCode(
    authorizationCode: string,
    codeVerifier: string,
  ): Promise<SharedInboxOAuthCodeExchangeResult> {
    try {
      const { tokens } = await this.createOAuth2Client().getToken({
        code: authorizationCode,
        codeVerifier,
      });
      if (!tokens.access_token) {
        this.logger.warn(
          'Google OAuth token exchange did not return an access token',
        );
        throw new BadGatewayException(
          'Could not complete Gmail connection with Google',
        );
      }
      return {
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token ?? undefined,
        scope: tokens.scope,
      };
    } catch (error) {
      if (error instanceof BadGatewayException) {
        throw error;
      }
      this.logger.warn('Google OAuth token exchange failed');
      throw new BadGatewayException(
        'Could not complete Gmail connection with Google',
      );
    }
  }

  async getMailboxAddress(accessToken: string): Promise<string> {
    const response = await fetch(GMAIL_USER_PROFILE_URL, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok) {
      this.logger.warn(
        `Gmail users.getProfile failed with status ${response.status}`,
      );
      throw new BadGatewayException(
        'Could not read the Gmail mailbox profile from Google',
      );
    }
    const mailboxProfile = (await response.json()) as GmailUserProfile;
    return mailboxProfile.emailAddress;
  }
}
