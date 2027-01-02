import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PermissionModule } from '@/permission/permission.module';
import { SharedInboxController } from '@/envoye/shared-inbox/shared-inbox.controller';
import { SharedInboxService } from '@/envoye/shared-inbox/shared-inbox.service';
import { SharedInboxConnectService } from '@/envoye/shared-inbox/shared-inbox-connect.service';
import { GmailSharedInboxConnector } from '@/envoye/shared-inbox/connectors/gmail/gmail-shared-inbox-connector';
import { GoogleOAuthClientModule } from '@/envoye/shared-inbox/connectors/gmail/google-oauth-client.module';
import { SharedInboxCredentialCryptoService } from '@/envoye/shared-inbox/shared-inbox-credential-crypto.service';

@Module({
  imports: [ConfigModule, PermissionModule, GoogleOAuthClientModule],
  providers: [
    SharedInboxService,
    SharedInboxConnectService,
    GmailSharedInboxConnector,
    SharedInboxCredentialCryptoService,
  ],
  controllers: [SharedInboxController],
})
export class SharedInboxModule {}
