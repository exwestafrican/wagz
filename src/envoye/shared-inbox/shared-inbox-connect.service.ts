import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '@/prisma/prisma.service';
import RequestUser from '@/auth/domain/request-user';
import { PermissionService } from '@/permission/permission.service';
import { PERMISSIONS } from '@/permission/types';
import {
  SharedInbox,
  SharedInboxConnectionStatus,
} from '@/generated/prisma/client';
import {
  canTeammateFinish,
  expiresAt,
} from '@/envoye/shared-inbox/shared-inbox-oauth-attempt';
import { GMAIL_READONLY_SCOPE } from '@/envoye/shared-inbox/shared-inbox-connect.constants';
import {
  decryptSharedInboxSecret,
  encryptSharedInboxSecret,
} from '@/envoye/shared-inbox/shared-inbox-credential-crypto';
import {
  grantedScopesIncludeReadonly,
  SharedInboxGoogleClient,
} from '@/envoye/shared-inbox/shared-inbox-google.client';
import { readSharedInboxGoogleOAuthConfig } from '@/envoye/shared-inbox/shared-inbox-google-oauth.config';

function hashOAuthState(state: string): string {
  return createHash('sha256').update(state).digest('hex');
}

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
    private readonly permissionService: PermissionService,
    private readonly configService: ConfigService,
  ) {}

  private requireGoogleOAuthConfig() {
    const config = readSharedInboxGoogleOAuthConfig(this.configService);
    if (!config) {
      throw new ServiceUnavailableException(
        'Gmail connection is not configured on this server',
      );
    }
    return config;
  }

  async startConnect(
    requestUser: RequestUser,
    sharedInboxId: number,
  ): Promise<{ authorizationUrl: string }> {
    const sharedInbox = await this.prismaService.sharedInbox.findUnique({
      where: { id: sharedInboxId },
    });
    if (!sharedInbox) {
      throw new NotFoundException();
    }

    const googleOAuthConfig = this.requireGoogleOAuthConfig();

    return this.permissionService.runIfActiveWorkspaceMemberAndPermitted(
      requestUser,
      sharedInbox.workspaceCode,
      PERMISSIONS.MANAGE_CHANNELS,
      async (admin) => {
        const state = randomBytes(32).toString('base64url');
        const { codeVerifier, codeChallenge } = createPkcePair();
        const { ciphertext: encryptedCodeVerifier, encryptionKeyVersion } =
          encryptSharedInboxSecret(
            codeVerifier,
            sharedInbox.id,
            googleOAuthConfig.encryptionKeyMaterial,
          );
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

        const googleClient = new SharedInboxGoogleClient(googleOAuthConfig);
        const authorizationUrl = googleClient.buildAuthorizationUrl({
          state,
          codeChallenge,
          loginHint: sharedInbox.email,
        });

        this.logger.log(
          `Started Gmail connect; sharedInboxId=${sharedInbox.id} startedById=${admin.id}`,
        );

        return { authorizationUrl };
      },
    );
  }

  async completeConnect(
    requestUser: RequestUser,
    authorizationCode: string,
    state: string,
  ): Promise<SharedInbox> {
    const googleOAuthConfig = this.requireGoogleOAuthConfig();
    const stateHash = hashOAuthState(state);
    const connectAttempt =
      await this.prismaService.sharedInboxOAuthAttempt.findUnique({
        where: { stateHash },
        include: { sharedInbox: true },
      });

    if (!connectAttempt) {
      throw new BadRequestException(
        'This Gmail connect attempt is invalid or has already finished',
      );
    }

    const sharedInbox = connectAttempt.sharedInbox;
    const now = new Date();

    return this.permissionService.runIfActiveWorkspaceMemberAndPermitted(
      requestUser,
      sharedInbox.workspaceCode,
      PERMISSIONS.MANAGE_CHANNELS,
      async (admin) => {
        if (!canTeammateFinish(connectAttempt, admin.id, now)) {
          throw new BadRequestException(
            'This Gmail connect attempt has expired or can only be finished by the admin who started it',
          );
        }

        const codeVerifier = decryptSharedInboxSecret(
          connectAttempt.encryptedCodeVerifier,
          sharedInbox.id,
          googleOAuthConfig.encryptionKeyMaterial,
        );
        const googleClient = new SharedInboxGoogleClient(googleOAuthConfig);

        try {
          const tokenResponse = await googleClient.exchangeAuthorizationCode(
            authorizationCode,
            codeVerifier,
          );

          if (!tokenResponse.refresh_token) {
            await this.consumeConnectAttempt(connectAttempt.id, now);
            throw new BadRequestException(
              'Google did not return a refresh token. Try connecting again and approve access when asked.',
            );
          }

          if (
            !tokenResponse.scope ||
            !grantedScopesIncludeReadonly(tokenResponse.scope)
          ) {
            await this.consumeConnectAttempt(connectAttempt.id, now);
            throw new BadRequestException(
              'Gmail read access was not granted for this connection',
            );
          }

          const mailboxProfile = await googleClient.getMailboxProfile(
            tokenResponse.access_token,
          );
          const authorizedEmail = mailboxProfile.emailAddress
            .trim()
            .toLowerCase();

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
            encryptSharedInboxSecret(
              tokenResponse.refresh_token,
              sharedInbox.id,
              googleOAuthConfig.encryptionKeyMaterial,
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
      },
    );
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
