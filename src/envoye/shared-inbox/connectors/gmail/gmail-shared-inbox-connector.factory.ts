import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SharedInboxConnector } from '@/envoye/shared-inbox/connectors/shared-inbox-connector';
import {
  isGmailConnectConfigured,
  readGmailOAuthConfig,
} from '@/envoye/shared-inbox/connectors/gmail/gmail-oauth.config';
import { GmailSharedInboxConnector } from '@/envoye/shared-inbox/connectors/gmail/gmail-shared-inbox-connector';

@Injectable()
export class GmailSharedInboxConnectorFactory {
  constructor(private readonly configService: ConfigService) {}

  create(): SharedInboxConnector | null {
    if (!isGmailConnectConfigured(this.configService)) {
      return null;
    }
    const oauthConfig = readGmailOAuthConfig(this.configService);
    if (!oauthConfig) {
      return null;
    }
    return new GmailSharedInboxConnector(oauthConfig);
  }
}
