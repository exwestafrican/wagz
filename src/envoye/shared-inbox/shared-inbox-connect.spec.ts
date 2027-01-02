import { Test } from '@nestjs/testing';
import { ConfigModule, ConfigService } from '@nestjs/config';
import {
  BadRequestException,
  ForbiddenException,
  INestApplication,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash } from 'crypto';
import { PrismaModule } from '@/prisma/prisma.module';
import { PrismaService } from '@/prisma/prisma.service';
import RequestUser from '@/auth/domain/request-user';
import { PermissionService } from '@/permission/permission.service';
import { RoleService } from '@/permission/role/role.service';
import { ROLES } from '@/permission/types';
import { createTestApp } from '@/test-helpers/test-app';
import { resetDb } from '@/test-helpers/rest-db';
import Factory, { PersistStrategy } from '@/factories/factory';
import workspaceFactory from '@/factories/workspace.factory';
import teammateFactory from '@/factories/teammate.factory';
import sharedInboxFactory from '@/factories/shared-inbox.factory';
import sharedInboxOAuthAttemptFactory from '@/factories/shared-inbox-oauth-attempt.factory';
import {
  SharedInbox,
  SharedInboxConnectionStatus,
  Teammate,
  Workspace,
} from '@/generated/prisma/client';
import { SharedInboxController } from '@/envoye/shared-inbox/shared-inbox.controller';
import { SharedInboxService } from '@/envoye/shared-inbox/shared-inbox.service';
import { SharedInboxConnectService } from '@/envoye/shared-inbox/shared-inbox-connect.service';
import { GMAIL_READONLY_SCOPE } from '@/envoye/shared-inbox/connectors/gmail/gmail-shared-inbox-connector.constants';
import { GmailSharedInboxConnectorFactory } from '@/envoye/shared-inbox/connectors/gmail/gmail-shared-inbox-connector.factory';
import { SharedInboxCredentialCryptoService } from '@/envoye/shared-inbox/shared-inbox-credential-crypto.service';

const testEncryptionKey = Buffer.alloc(32, 7).toString('base64');

function hashOAuthState(state: string): string {
  return createHash('sha256').update(state).digest('hex');
}

describe('SharedInbox Gmail connect', () => {
  let app: INestApplication;
  let prismaService: PrismaService;
  let factory: PersistStrategy;
  let controller: SharedInboxController;
  let koboMart: Workspace;
  let admin: Teammate;
  let requestUser: RequestUser;
  let fetchSpy: jest.SpiedFunction<typeof fetch>;
  let credentialCryptoService: SharedInboxCredentialCryptoService;

  function addTeammate(workspace: Workspace, email: string, role: string) {
    return factory.persist('teammate', () =>
      teammateFactory.build({
        workspaceCode: workspace.code,
        email,
        groups: [role],
      }),
    );
  }

  async function addSharedInbox(overrides: Partial<SharedInbox> = {}) {
    return factory.persist('sharedInbox', () =>
      sharedInboxFactory.build({
        workspaceCode: koboMart.code,
        email: 'support@kobomart.com',
        createdById: admin.id,
        ...overrides,
      }),
    );
  }

  async function addConnectAttempt(params: {
    sharedInbox: SharedInbox;
    startedBy: Teammate;
    state: string;
    codeVerifier: string;
    consumedAt?: Date | null;
    expiresAt?: Date;
  }) {
    const { ciphertext: encryptedCodeVerifier, encryptionKeyVersion } =
      credentialCryptoService.encrypt(
        params.codeVerifier,
        params.sharedInbox.id,
      );
    await factory.persist('sharedInboxOAuthAttempt', () =>
      sharedInboxOAuthAttemptFactory.build({
        sharedInboxId: params.sharedInbox.id,
        startedById: params.startedBy.id,
        stateHash: hashOAuthState(params.state),
        encryptedCodeVerifier,
        encryptionKeyVersion,
        consumedAt: params.consumedAt ?? null,
        expiresAt: params.expiresAt ?? new Date(Date.now() + 10 * 60 * 1000),
      }),
    );
  }

  function fetchUrlFromInput(input: RequestInfo | URL): string {
    if (input instanceof URL) {
      return input.toString();
    }
    if (typeof input === 'string') {
      return input;
    }
    return input.url;
  }

  function mockGoogleOAuthSuccess(params: {
    refreshToken: string;
    mailboxEmail: string;
  }) {
    fetchSpy.mockImplementation((input: RequestInfo | URL) => {
      const url = fetchUrlFromInput(input);
      if (url.includes('oauth2.googleapis.com/token')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              access_token: 'google-access-token',
              refresh_token: params.refreshToken,
              scope: GMAIL_READONLY_SCOPE,
              token_type: 'Bearer',
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('gmail.googleapis.com/gmail/v1/users/me/profile')) {
        return Promise.resolve(
          new Response(JSON.stringify({ emailAddress: params.mailboxEmail }), {
            status: 200,
          }),
        );
      }
      return Promise.reject(
        new Error(`Unexpected fetch URL in connect test: ${url}`),
      );
    });
  }

  function mockGoogleOAuthWithoutRefreshToken(mailboxEmail: string) {
    fetchSpy.mockImplementation((input: RequestInfo | URL) => {
      const url = fetchUrlFromInput(input);
      if (url.includes('oauth2.googleapis.com/token')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              access_token: 'google-access-token',
              scope: GMAIL_READONLY_SCOPE,
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('gmail.googleapis.com/gmail/v1/users/me/profile')) {
        return Promise.resolve(
          new Response(JSON.stringify({ emailAddress: mailboxEmail }), {
            status: 200,
          }),
        );
      }
      return Promise.reject(
        new Error(`Unexpected fetch URL in connect test: ${url}`),
      );
    });
  }

  beforeAll(async () => {
    process.env.GOOGLE_OAUTH_CLIENT_ID = 'test-google-client-id';
    process.env.GOOGLE_OAUTH_CLIENT_SECRET = 'test-google-client-secret';
    process.env.GOOGLE_OAUTH_REDIRECT_URI =
      'http://localhost:3000/shared-inbox/gmail/callback';
    process.env.SHARED_INBOX_ENCRYPTION_KEY = testEncryptionKey;

    const module = await Test.createTestingModule({
      imports: [ConfigModule.forRoot(), PrismaModule],
      providers: [],
    }).compile();
    app = await createTestApp(module);
    prismaService = app.get(PrismaService);
    factory = Factory.createStrategy(prismaService);
    const roleService = new RoleService();
    const permissionService = new PermissionService(prismaService, roleService);
    const configService = app.get(ConfigService);
    credentialCryptoService = new SharedInboxCredentialCryptoService(
      configService,
    );
    const gmailConnectorFactory = new GmailSharedInboxConnectorFactory(
      configService,
    );
    controller = new SharedInboxController(
      new SharedInboxService(prismaService),
      new SharedInboxConnectService(
        prismaService,
        gmailConnectorFactory,
        credentialCryptoService,
      ),
      permissionService,
    );
  });

  beforeEach(async () => {
    fetchSpy = jest.spyOn(global, 'fetch');

    koboMart = await factory.persist('workspace', () =>
      workspaceFactory.build({ name: 'Kobo Mart' }),
    );
    admin = await addTeammate(
      koboMart,
      'laura@kobomart.com',
      ROLES.WorkspaceAdmin.code,
    );
    requestUser = RequestUser.of(admin.email);
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await resetDb(prismaService);
  });

  afterAll(async () => {
    delete process.env.GOOGLE_OAUTH_CLIENT_ID;
    delete process.env.GOOGLE_OAUTH_CLIENT_SECRET;
    delete process.env.GOOGLE_OAUTH_REDIRECT_URI;
    delete process.env.SHARED_INBOX_ENCRYPTION_KEY;
    await app.close();
  });

  describe('startSharedInboxConnect', () => {
    it('lets an admin start connecting Gmail and returns a Google authorization URL', async () => {
      const supportInbox = await addSharedInbox();

      const connectStart = await controller.startSharedInboxConnect(
        requestUser,
        { sharedInboxId: supportInbox.id },
      );

      const authorizationUrl = new URL(connectStart.authorizationUrl);
      expect(authorizationUrl.origin).toBe('https://accounts.google.com');
      expect(authorizationUrl.pathname).toBe('/o/oauth2/v2/auth');
      expect(authorizationUrl.searchParams.get('client_id')).toBe(
        'test-google-client-id',
      );
      expect(authorizationUrl.searchParams.get('redirect_uri')).toBe(
        'http://localhost:3000/shared-inbox/gmail/callback',
      );
      expect(authorizationUrl.searchParams.get('access_type')).toBe('offline');
      expect(authorizationUrl.searchParams.get('prompt')).toBe('consent');
      expect(authorizationUrl.searchParams.get('code_challenge_method')).toBe(
        'S256',
      );
      expect(authorizationUrl.searchParams.get('login_hint')).toBe(
        'support@kobomart.com',
      );
      expect(authorizationUrl.searchParams.get('scope')).toBe(
        GMAIL_READONLY_SCOPE,
      );
      expect(authorizationUrl.searchParams.get('code_challenge')).toBeTruthy();

      const storedAttempts =
        await prismaService.sharedInboxOAuthAttempt.findMany({
          where: { sharedInboxId: supportInbox.id },
        });
      expect(storedAttempts).toHaveLength(1);
      expect(storedAttempts[0]?.startedById).toBe(admin.id);
      expect(storedAttempts[0]?.consumedAt).toBeNull();
    });

    it('rejects a teammate who cannot manage channels', async () => {
      const supportInbox = await addSharedInbox();
      const supportStaff = await addTeammate(
        koboMart,
        'dan@kobomart.com',
        ROLES.SupportStaff.code,
      );

      await expect(
        controller.startSharedInboxConnect(RequestUser.of(supportStaff.email), {
          sharedInboxId: supportInbox.id,
        }),
      ).rejects.toThrow(ForbiddenException);

      expect(await prismaService.sharedInboxOAuthAttempt.count()).toBe(0);
    });

    it('reports when Gmail connection is not configured', async () => {
      const supportInbox = await addSharedInbox();
      const permissionService = new PermissionService(
        prismaService,
        new RoleService(),
      );
      const unconfiguredConnectService = new SharedInboxConnectService(
        prismaService,
        new GmailSharedInboxConnectorFactory({
          get: () => undefined,
        } as unknown as ConfigService),
        credentialCryptoService,
      );
      const unconfiguredController = new SharedInboxController(
        new SharedInboxService(prismaService),
        unconfiguredConnectService,
        permissionService,
      );

      await expect(
        unconfiguredController.startSharedInboxConnect(requestUser, {
          sharedInboxId: supportInbox.id,
        }),
      ).rejects.toThrow(ServiceUnavailableException);
    });
  });

  describe('completeSharedInboxOAuth', () => {
    it('connects Gmail when the Google account matches the shared inbox email', async () => {
      const supportInbox = await addSharedInbox();
      const oauthState = 'connect-state-success';
      const codeVerifier = 'pkce-verifier-success';
      await addConnectAttempt({
        sharedInbox: supportInbox,
        startedBy: admin,
        state: oauthState,
        codeVerifier,
      });
      mockGoogleOAuthSuccess({
        refreshToken: 'google-refresh-token',
        mailboxEmail: 'support@kobomart.com',
      });

      const connectedInbox = await controller.completeSharedInboxOAuth(
        requestUser,
        { code: 'google-auth-code', state: oauthState },
      );

      expect(connectedInbox).toMatchObject({
        id: supportInbox.id,
        connectionStatus: SharedInboxConnectionStatus.CONNECTED,
      });

      const persistedInbox = await prismaService.sharedInbox.findUniqueOrThrow({
        where: { id: supportInbox.id },
      });
      expect(persistedInbox.connectedAt).toBeInstanceOf(Date);
      expect(persistedInbox.connectedById).toBe(admin.id);

      const storedCredential =
        await prismaService.sharedInboxCredential.findUniqueOrThrow({
          where: { sharedInboxId: supportInbox.id },
        });
      expect(storedCredential.grantedScopes).toBe(GMAIL_READONLY_SCOPE);
      expect(storedCredential.connectedById).toBe(admin.id);
      expect(storedCredential.encryptedRefreshToken).not.toBe(
        'google-refresh-token',
      );

      const finishedAttempt =
        await prismaService.sharedInboxOAuthAttempt.findFirstOrThrow({
          where: { sharedInboxId: supportInbox.id },
        });
      expect(finishedAttempt.consumedAt).toBeInstanceOf(Date);
    });

    it('rejects a teammate who cannot manage channels', async () => {
      const supportInbox = await addSharedInbox();
      await addConnectAttempt({
        sharedInbox: supportInbox,
        startedBy: admin,
        state: 'connect-state-forbidden',
        codeVerifier: 'pkce-verifier',
      });
      const supportStaff = await addTeammate(
        koboMart,
        'dan@kobomart.com',
        ROLES.SupportStaff.code,
      );

      await expect(
        controller.completeSharedInboxOAuth(
          RequestUser.of(supportStaff.email),
          { code: 'google-auth-code', state: 'connect-state-forbidden' },
        ),
      ).rejects.toThrow(ForbiddenException);

      expect(
        await prismaService.sharedInboxCredential.count({
          where: { sharedInboxId: supportInbox.id },
        }),
      ).toBe(0);
    });

    it('rejects a different admin who did not start the connect attempt', async () => {
      const supportInbox = await addSharedInbox();
      const otherAdmin = await addTeammate(
        koboMart,
        'maria@kobomart.com',
        ROLES.WorkspaceAdmin.code,
      );
      await addConnectAttempt({
        sharedInbox: supportInbox,
        startedBy: admin,
        state: 'connect-state-wrong-admin',
        codeVerifier: 'pkce-verifier',
      });

      await expect(
        controller.completeSharedInboxOAuth(RequestUser.of(otherAdmin.email), {
          code: 'google-auth-code',
          state: 'connect-state-wrong-admin',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(
        await prismaService.sharedInboxCredential.count({
          where: { sharedInboxId: supportInbox.id },
        }),
      ).toBe(0);
    });

    it('rejects an expired connect attempt', async () => {
      const supportInbox = await addSharedInbox();
      await addConnectAttempt({
        sharedInbox: supportInbox,
        startedBy: admin,
        state: 'connect-state-expired',
        codeVerifier: 'pkce-verifier',
        expiresAt: new Date(Date.now() - 60_000),
      });

      await expect(
        controller.completeSharedInboxOAuth(requestUser, {
          code: 'google-auth-code',
          state: 'connect-state-expired',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects a connect attempt that was already finished', async () => {
      const supportInbox = await addSharedInbox();
      await addConnectAttempt({
        sharedInbox: supportInbox,
        startedBy: admin,
        state: 'connect-state-reused',
        codeVerifier: 'pkce-verifier',
        consumedAt: new Date(),
      });

      await expect(
        controller.completeSharedInboxOAuth(requestUser, {
          code: 'google-auth-code',
          state: 'connect-state-reused',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects when the Google account does not match the shared inbox email', async () => {
      const supportInbox = await addSharedInbox();
      const oauthState = 'connect-state-mismatch';
      await addConnectAttempt({
        sharedInbox: supportInbox,
        startedBy: admin,
        state: oauthState,
        codeVerifier: 'pkce-verifier',
      });
      mockGoogleOAuthSuccess({
        refreshToken: 'google-refresh-token',
        mailboxEmail: 'billing@kobomart.com',
      });

      await expect(
        controller.completeSharedInboxOAuth(requestUser, {
          code: 'google-auth-code',
          state: oauthState,
        }),
      ).rejects.toThrow(
        'The Google account you signed in with does not match this shared inbox email',
      );

      const persistedInbox = await prismaService.sharedInbox.findUniqueOrThrow({
        where: { id: supportInbox.id },
      });
      expect(persistedInbox.connectionStatus).toBe(
        SharedInboxConnectionStatus.PENDING_CONNECTION,
      );
      expect(
        await prismaService.sharedInboxCredential.count({
          where: { sharedInboxId: supportInbox.id },
        }),
      ).toBe(0);

      const finishedAttempt =
        await prismaService.sharedInboxOAuthAttempt.findFirstOrThrow({
          where: { sharedInboxId: supportInbox.id },
        });
      expect(finishedAttempt.consumedAt).toBeInstanceOf(Date);
    });

    it('rejects when Google does not return a refresh token', async () => {
      const supportInbox = await addSharedInbox();
      const oauthState = 'connect-state-no-refresh';
      await addConnectAttempt({
        sharedInbox: supportInbox,
        startedBy: admin,
        state: oauthState,
        codeVerifier: 'pkce-verifier',
      });
      mockGoogleOAuthWithoutRefreshToken('support@kobomart.com');

      await expect(
        controller.completeSharedInboxOAuth(requestUser, {
          code: 'google-auth-code',
          state: oauthState,
        }),
      ).rejects.toThrow(BadRequestException);

      expect(
        await prismaService.sharedInboxCredential.count({
          where: { sharedInboxId: supportInbox.id },
        }),
      ).toBe(0);
    });
  });
});
