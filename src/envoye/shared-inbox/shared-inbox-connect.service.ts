import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '@/prisma/prisma.service';
import {
  SharedInbox,
  SharedInboxConnectionStatus,
  SharedInboxOAuthAttempt,
  Teammate,
} from '@/generated/prisma/client';
import {
  canTeammateFinish,
  expiresAt,
} from '@/envoye/shared-inbox/shared-inbox-oauth-attempt';
import { GMAIL_READONLY_SCOPE } from '@/envoye/shared-inbox/connectors/gmail/gmail-shared-inbox-connector.constants';
import { grantedGmailReadonlyScope } from '@/envoye/shared-inbox/connectors/gmail/gmail-shared-inbox-connector';
import { GmailSharedInboxConnectorFactory } from '@/envoye/shared-inbox/connectors/gmail/gmail-shared-inbox-connector.factory';
import { SharedInboxConnector } from '@/envoye/shared-inbox/connectors/shared-inbox-connector';
import { SharedInboxCredentialCryptoService } from '@/envoye/shared-inbox/shared-inbox-credential-crypto.service';

function hashOAuthState(state: string): string {
  return createHash('sha256').update(state).digest('hex');
}

export type SharedInboxConnectAttemptWithInbox = SharedInboxOAuthAttempt & {
  sharedInbox: SharedInbox;
};

function createPkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = randomBytes(32).toString('base64url');
  const codeChallenge = createHash('sha256')
    .update(codeVerifier)
    .digest('base64url');
  return { codeVerifier, codeChallenge };
}

@Injectable()
export class SharedInboxConnectService {
  private readonly logger = new Logger(SharedInboxConnectService.name);

  constructor(
    private readonly prismaService: PrismaService,
    private readonly gmailConnectorFactory: GmailSharedInboxConnectorFactory,
    private readonly credentialCryptoService: SharedInboxCredentialCryptoService,
  ) {}

  async findConnectAttemptByState(
    state: string,
  ): Promise<SharedInboxConnectAttemptWithInbox | null> {
    return this.prismaService.sharedInboxOAuthAttempt.findUnique({
      where: { stateHash: hashOAuthState(state) },
      include: { sharedInbox: true },
    });
  }

  private requireConnector(): SharedInboxConnector {
    const connector = this.gmailConnectorFactory.create();
    if (!connector) {
      throw new ServiceUnavailableException(
        'Gmail connection is not configured on this server',
      );
    }
    return connector;
  }

  async startConnect(
    admin: Teammate,
    sharedInbox: SharedInbox,
  ): Promise<{ authorizationUrl: string }> {
    const connector = this.requireConnector();

    const state = randomBytes(32).toString('base64url');
    const { codeVerifier, codeChallenge } = createPkcePair();
    const { ciphertext: encryptedCodeVerifier, encryptionKeyVersion } =
      this.credentialCryptoService.encrypt(codeVerifier, sharedInbox.id);
    const startedAt = new Date();

    await this.prismaService.sharedInboxOAuthAttempt.create({
      data: {
        sharedInboxId: sharedInbox.id,
        startedById: admin.id,
        stateHash: hashOAuthState(state),
        encryptedCodeVerifier,
        encryptionKeyVersion,
        expiresAt: expiresAt(startedAt),
      },
    });

    const authorizationUrl = connector.buildAuthorizationUrl({
      state,
      codeChallenge,
      loginHint: sharedInbox.email,
    });

    this.logger.log(
      `Started Gmail connect; sharedInboxId=${sharedInbox.id} startedById=${admin.id}`,
    );

    return { authorizationUrl };
  }

  async completeConnect(
    admin: Teammate,
    connectAttempt: SharedInboxConnectAttemptWithInbox,
    authorizationCode: string,
  ): Promise<SharedInbox> {
    const connector = this.requireConnector();
    const sharedInbox = connectAttempt.sharedInbox;
    const now = new Date();

    if (!canTeammateFinish(connectAttempt, admin.id, now)) {
      throw new BadRequestException(
        'This Gmail connect attempt has expired or can only be finished by the admin who started it',
      );
    }

    const codeVerifier = this.credentialCryptoService.decrypt(
      connectAttempt.encryptedCodeVerifier,
      sharedInbox.id,
    );

    try {
      const tokenExchange = await connector.exchangeAuthorizationCode(
        authorizationCode,
        codeVerifier,
      );

      if (!tokenExchange.refreshToken) {
        await this.consumeConnectAttempt(connectAttempt.id, now);
        throw new BadRequestException(
          'Google did not return a refresh token. Try connecting again and approve access when asked.',
        );
      }

      if (
        !tokenExchange.scope ||
        !grantedGmailReadonlyScope(tokenExchange.scope)
      ) {
        await this.consumeConnectAttempt(connectAttempt.id, now);
        throw new BadRequestException(
          'Gmail read access was not granted for this connection',
        );
      }

      const mailboxAddress = await connector.getMailboxAddress(
        tokenExchange.accessToken,
      );
      const authorizedEmail = mailboxAddress.trim().toLowerCase();

      if (authorizedEmail !== sharedInbox.email) {
        await this.consumeConnectAttempt(connectAttempt.id, now);
        this.logger.warn(
          `Gmail connect address mismatch; sharedInboxId=${sharedInbox.id} startedById=${connectAttempt.startedById}`,
        );
        throw new BadRequestException(
          'The Google account you signed in with does not match this shared inbox email',
        );
      }

      const { ciphertext: encryptedRefreshToken, encryptionKeyVersion } =
        this.credentialCryptoService.encrypt(
          tokenExchange.refreshToken,
          sharedInbox.id,
        );

      const connectedInbox = await this.prismaService.$transaction(
        async (transaction) => {
          await transaction.sharedInboxOAuthAttempt.update({
            where: { id: connectAttempt.id },
            data: { consumedAt: now },
          });
          await transaction.sharedInboxCredential.upsert({
            where: { sharedInboxId: sharedInbox.id },
            create: {
              sharedInboxId: sharedInbox.id,
              encryptedRefreshToken,
              encryptionKeyVersion,
              grantedScopes: GMAIL_READONLY_SCOPE,
              connectedById: admin.id,
            },
            update: {
              encryptedRefreshToken,
              encryptionKeyVersion,
              grantedScopes: GMAIL_READONLY_SCOPE,
              connectedById: admin.id,
            },
          });
          return transaction.sharedInbox.update({
            where: { id: sharedInbox.id },
            data: {
              connectionStatus: SharedInboxConnectionStatus.CONNECTED,
              connectedAt: now,
              connectedById: admin.id,
            },
          });
        },
      );

      this.logger.log(
        `Connected Gmail for shared inbox; sharedInboxId=${sharedInbox.id} connectedById=${admin.id}`,
      );

      return connectedInbox;
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      await this.consumeConnectAttempt(connectAttempt.id, now);
      throw error;
    }
  }

  private async consumeConnectAttempt(
    connectAttemptId: number,
    consumedAt: Date,
  ): Promise<void> {
    await this.prismaService.sharedInboxOAuthAttempt.update({
      where: { id: connectAttemptId },
      data: { consumedAt },
    });
  }
}
