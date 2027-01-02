import { BadGatewayException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  BuildSharedInboxAuthorizationUrlParams,
  SharedInboxConnector,
  SharedInboxOAuthCodeExchangeResult,
} from '@/envoye/shared-inbox/connectors/shared-inbox-connector';
import {
  GMAIL_READONLY_SCOPE,
  GMAIL_USER_PROFILE_URL,
  GOOGLE_OAUTH_AUTHORIZATION_URL,
  GOOGLE_OAUTH_TOKEN_URL,
} from '@/envoye/shared-inbox/connectors/gmail/gmail-shared-inbox-connector.constants';

type GmailOAuthConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
};

type GoogleOAuthTokenResponse = {
  access_token: string;
  refresh_token?: string;
  scope?: string;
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

  private getGmailOAuthConfig(): GmailOAuthConfig {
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

  buildAuthorizationUrl(
    params: BuildSharedInboxAuthorizationUrlParams,
  ): string {
    const oauthConfig = this.getGmailOAuthConfig();
    const searchParams = new URLSearchParams({
      client_id: oauthConfig.clientId,
      redirect_uri: oauthConfig.redirectUri,
      response_type: 'code',
      scope: GMAIL_READONLY_SCOPE,
      access_type: 'offline',
      prompt: 'consent',
      state: params.state,
      code_challenge: params.codeChallenge,
      code_challenge_method: 'S256',
      login_hint: params.loginHint,
    });
    return `${GOOGLE_OAUTH_AUTHORIZATION_URL}?${searchParams.toString()}`;
  }

  async exchangeAuthorizationCode(
    authorizationCode: string,
    codeVerifier: string,
  ): Promise<SharedInboxOAuthCodeExchangeResult> {
    const oauthConfig = this.getGmailOAuthConfig();
    const body = new URLSearchParams({
      client_id: oauthConfig.clientId,
      client_secret: oauthConfig.clientSecret,
      code: authorizationCode,
      code_verifier: codeVerifier,
      grant_type: 'authorization_code',
      redirect_uri: oauthConfig.redirectUri,
    });
    const response = await fetch(GOOGLE_OAUTH_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!response.ok) {
      this.logger.warn(
        `Google OAuth token exchange failed with status ${response.status}`,
      );
      throw new BadGatewayException(
        'Could not complete Gmail connection with Google',
      );
    }
    const tokenResponse = (await response.json()) as GoogleOAuthTokenResponse;
    return {
      accessToken: tokenResponse.access_token,
      refreshToken: tokenResponse.refresh_token,
      scope: tokenResponse.scope,
    };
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
