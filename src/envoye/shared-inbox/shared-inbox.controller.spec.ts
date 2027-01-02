import { Test } from '@nestjs/testing';
import { ConfigModule, ConfigService } from '@nestjs/config';
import {
  ConflictException,
  ForbiddenException,
  INestApplication,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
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
import {
  SharedInbox,
  SharedInboxConnectionStatus,
  Teammate,
  TeammateStatus,
  Workspace,
} from '@/generated/prisma/client';
import { SharedInboxController } from '@/envoye/shared-inbox/shared-inbox.controller';
import { SharedInboxService } from '@/envoye/shared-inbox/shared-inbox.service';
import { SharedInboxConnectService } from '@/envoye/shared-inbox/shared-inbox-connect.service';
import { OAuth2Client } from 'google-auth-library';
import { GmailSharedInboxConnector } from '@/envoye/shared-inbox/connectors/gmail/gmail-shared-inbox-connector';
import { SharedInboxCredentialCryptoService } from '@/envoye/shared-inbox/shared-inbox-credential-crypto.service';
import { CreateSharedInboxDto } from '@/envoye/shared-inbox/dto/create-shared-inbox.dto';

describe('SharedInboxController', () => {
  let app: INestApplication;
  let prismaService: PrismaService;
  let factory: PersistStrategy;
  let controller: SharedInboxController;
  let koboMart: Workspace;
  let admin: Teammate;
  let requestUser: RequestUser;

  function addTeammate(workspace: Workspace, email: string, role: string) {
    return factory.persist('teammate', () =>
      teammateFactory.build({
        workspaceCode: workspace.code,
        email,
        groups: [role],
      }),
    );
  }

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [ConfigModule.forRoot(), PrismaModule],
      providers: [],
    }).compile();
    app = await createTestApp(module);
    prismaService = app.get(PrismaService);
    factory = Factory.createStrategy(prismaService);
    const permissionService = new PermissionService(
      prismaService,
      new RoleService(),
    );
    const configService = app.get(ConfigService);
    const mockOAuth2Client = {
      generateAuthUrl: jest.fn(),
      getToken: jest.fn(),
    } as unknown as OAuth2Client;
    controller = new SharedInboxController(
      new SharedInboxService(prismaService),
      new SharedInboxConnectService(
        prismaService,
        new GmailSharedInboxConnector(mockOAuth2Client),
        new SharedInboxCredentialCryptoService(configService),
      ),
      permissionService,
    );
  });

  beforeEach(async () => {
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
    await resetDb(prismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('createSharedInbox', () => {
    it('lets an admin add a shared inbox and records them as its creator', async () => {
      const createdInbox = await controller.createSharedInbox(requestUser, {
        workspaceCode: koboMart.code,
        email: 'Support@KoboMart.com',
        name: 'Support',
      });

      const expectedInbox = {
        workspaceCode: koboMart.code,
        email: 'support@kobomart.com',
        name: 'Support',
        createdById: admin.id,
        connectionStatus: SharedInboxConnectionStatus.PENDING_CONNECTION,
      };
      expect(createdInbox).toMatchObject(expectedInbox);
      expect(
        await prismaService.sharedInbox.findUniqueOrThrow({
          where: { id: createdInbox.id },
        }),
      ).toMatchObject(expectedInbox);
    });

    it('rejects a teammate who cannot manage channels', async () => {
      const supportStaff = await addTeammate(
        koboMart,
        'dan@kobomart.com',
        ROLES.SupportStaff.code,
      );

      await expect(
        controller.createSharedInbox(RequestUser.of(supportStaff.email), {
          workspaceCode: koboMart.code,
          email: 'support@kobomart.com',
          name: 'Support',
        }),
      ).rejects.toThrow(ForbiddenException);
      expect(await prismaService.sharedInbox.count()).toBe(0);
    });

    it('rejects an admin of another workspace', async () => {
      const zuriBakery = await factory.persist('workspace', () =>
        workspaceFactory.build({ name: 'Zuri Bakery' }),
      );

      await expect(
        controller.createSharedInbox(requestUser, {
          workspaceCode: zuriBakery.code,
          email: 'support@zuribakery.com',
          name: 'Support',
        }),
      ).rejects.toThrow(ForbiddenException);
      expect(await prismaService.sharedInbox.count()).toBe(0);
    });

    it('returns a conflict when the workspace already has that email in another case', async () => {
      await factory.persist('sharedInbox', () =>
        sharedInboxFactory.build({
          workspaceCode: koboMart.code,
          email: 'support@kobomart.com',
          createdById: admin.id,
        }),
      );

      await expect(
        controller.createSharedInbox(requestUser, {
          workspaceCode: koboMart.code,
          email: 'SUPPORT@kobomart.com',
          name: 'Customer care',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('listSharedInboxes', () => {
    function addSharedInbox(
      creator: Teammate,
      overrides: Partial<SharedInbox>,
    ) {
      return factory.persist('sharedInbox', () =>
        sharedInboxFactory.build({
          workspaceCode: creator.workspaceCode,
          createdById: creator.id,
          ...overrides,
        }),
      );
    }

    it('shows a teammate the inboxes in their workspace, oldest first', async () => {
      const member = await addTeammate(
        koboMart,
        'dan@kobomart.com',
        ROLES.WorkspaceMember.code,
      );
      // Insert the newer inbox first so the test fails without an explicit order.
      const olderInboxId = sharedInboxFactory.build().id;
      const billingInbox = await addSharedInbox(admin, {
        name: 'Billing',
        email: 'billing@kobomart.com',
      });
      const supportInbox = await addSharedInbox(admin, {
        id: olderInboxId,
        name: 'Support',
        email: 'support@kobomart.com',
      });
      const zuriBakery = await factory.persist('workspace', () =>
        workspaceFactory.build({ name: 'Zuri Bakery' }),
      );
      const zuriAdmin = await addTeammate(
        zuriBakery,
        'marvin@zuribakery.com',
        ROLES.WorkspaceAdmin.code,
      );
      await addSharedInbox(zuriAdmin, { email: 'orders@zuribakery.com' });

      const sharedInboxes = await controller.listSharedInboxes(
        RequestUser.of(member.email),
        { workspaceCode: koboMart.code },
      );

      expect(sharedInboxes).toMatchObject([
        {
          id: supportInbox.id,
          name: 'Support',
          email: 'support@kobomart.com',
          createdById: admin.id,
          connectionStatus: SharedInboxConnectionStatus.PENDING_CONNECTION,
        },
        {
          id: billingInbox.id,
          name: 'Billing',
          email: 'billing@kobomart.com',
          createdById: admin.id,
          connectionStatus: SharedInboxConnectionStatus.PENDING_CONNECTION,
        },
      ]);
    });

    it('returns an empty list when the workspace has no inboxes', async () => {
      expect(
        await controller.listSharedInboxes(requestUser, {
          workspaceCode: koboMart.code,
        }),
      ).toEqual([]);
    });

    it('rejects someone who is not in the workspace', async () => {
      await addSharedInbox(admin, {});

      await expect(
        controller.listSharedInboxes(RequestUser.of('outsider@example.com'), {
          workspaceCode: koboMart.code,
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects a teammate who is no longer active', async () => {
      await prismaService.teammate.update({
        where: { id: admin.id },
        data: { status: TeammateStatus.DISABLED },
      });

      await expect(
        controller.listSharedInboxes(requestUser, {
          workspaceCode: koboMart.code,
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('request validation', () => {
    async function invalidFields(overrides: Record<string, unknown>) {
      const dto = plainToInstance(CreateSharedInboxDto, {
        workspaceCode: koboMart.code,
        email: 'support@kobomart.com',
        name: 'Support',
        ...overrides,
      });
      const validationErrors = await validate(dto);
      return validationErrors.map(
        (validationError) => validationError.property,
      );
    }

    it('accepts a valid request', async () => {
      expect(await invalidFields({})).toEqual([]);
    });

    it.each([
      ['missing', undefined],
      ['empty', ''],
      ['blank', '   '],
      ['longer than 100 characters', 'a'.repeat(101)],
    ])('rejects a name that is %s', async (_description, name) => {
      expect(await invalidFields({ name })).toEqual(['name']);
    });

    it.each([undefined, 'not-an-email'])(
      'rejects the email %p',
      async (email) => {
        expect(await invalidFields({ email })).toEqual(['email']);
      },
    );
  });
});
