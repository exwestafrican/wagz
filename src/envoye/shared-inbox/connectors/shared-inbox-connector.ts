export type BuildSharedInboxAuthorizationUrlParams = {
  state: string;
  codeChallenge: string;
  loginHint: string;
};

export type SharedInboxOAuthCodeExchangeResult = {
  accessToken: string;
  refreshToken?: string;
  scope?: string;
};

export interface SharedInboxConnector {
  buildAuthorizationUrl(params: BuildSharedInboxAuthorizationUrlParams): string;

  exchangeAuthorizationCode(
    authorizationCode: string,
    codeVerifier: string,
  ): Promise<SharedInboxOAuthCodeExchangeResult>;

  getMailboxAddress(accessToken: string): Promise<string>;
}
