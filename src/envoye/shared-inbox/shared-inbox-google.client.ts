import { BadGatewayException, Logger } from '@nestjs/common';
import {
  GMAIL_READONLY_SCOPE,
  GMAIL_USER_PROFILE_URL,
  GOOGLE_OAUTH_AUTHORIZATION_URL,
  GOOGLE_OAUTH_TOKEN_URL,
} from '@/envoye/shared-inbox/shared-inbox-connect.constants';
import { SharedInboxGoogleOAuthConfig } from '@/envoye/shared-inbox/shared-inbox-google-oauth.config';

export type GoogleOAuthTokenResponse = {
  access_token: string;
  refresh_token?: string;
  scope?: string;
  token_type?: string;
  expires_in?: number;
};

export type GmailUserProfile = {
  emailAddress: string;
};

export class SharedInboxGoogleClient {
  private readonly logger = new Logger(SharedInboxGoogleClient.name);

  constructor(private readonly config: SharedInboxGoogleOAuthConfig) {}

  buildAuthorizationUrl(params: {
    state: string;
    codeChallenge: string;
    loginHint: string;
  }): string {
    const searchParams = new URLSearchParams({
      client_id: this.config.clientId,
      redirect_uri: this.config.redirectUri,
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
    code: string,
    codeVerifier: string,
  ): Promise<GoogleOAuthTokenResponse> {
    const body = new URLSearchParams({
      client_id: this.config.clientId,
      client_secret: this.config.clientSecret,
      code,
      code_verifier: codeVerifier,
      grant_type: 'authorization_code',
      redirect_uri: this.config.redirectUri,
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
    return (await response.json()) as GoogleOAuthTokenResponse;
  }

  async getMailboxProfile(accessToken: string): Promise<GmailUserProfile> {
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
    return (await response.json()) as GmailUserProfile;
  }
}

export function grantedScopesIncludeReadonly(scopeValue: string): boolean {
  return scopeValue.split(/\s+/).includes(GMAIL_READONLY_SCOPE);
}
