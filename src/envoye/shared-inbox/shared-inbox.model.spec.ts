import { Test, TestingModule } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import { INestApplication } from '@nestjs/common';
import { PrismaModule } from '@/prisma/prisma.module';
import { PrismaService } from '@/prisma/prisma.service';
import PRISMA_CODES from '@/prisma/consts';
import { createTestApp } from '@/test-helpers/test-app';
import { resetDb } from '@/test-helpers/rest-db';
import Factory, { PersistStrategy } from '@/factories/factory';
import workspaceFactory from '@/factories/workspace.factory';
import teammateFactory from '@/factories/teammate.factory';
import sharedInboxFactory from '@/factories/shared-inbox.factory';
import { SharedInbox, Workspace } from '@/generated/prisma/client';

describe('SharedInbox model', () => {
  let app: INestApplication;
  let prismaService: PrismaService;
  let factory: PersistStrategy;
  let koboMart: Workspace;

  function addSharedInbox(overrides: Partial<SharedInbox>) {
    return factory.persist('sharedInbox', () =>
      sharedInboxFactory.build({ workspaceCode: koboMart.code, ...overrides }),
    );
  }

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [ConfigModule.forRoot(), PrismaModule],
      providers: [],
    }).compile();
    app = await createTestApp(module);
    prismaService = app.get<PrismaService>(PrismaService);
    factory = Factory.createStrategy(prismaService);
  });

  beforeEach(async () => {
    koboMart = await factory.persist('workspace', () =>
      workspaceFactory.build({ name: 'Kobo Mart' }),
    );
  });

  afterEach(async () => {
    await resetDb(prismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('lets a workspace hold several inboxes with different addresses', async () => {
    await addSharedInbox({
      emailAddress: 'support@kobomart.com',
      name: 'Support',
    });
    await addSharedInbox({
      emailAddress: 'sales@kobomart.com',
      name: 'Sales',
    });

    const workspaceWithInboxes =
      await prismaService.workspace.findUniqueOrThrow({
        where: { code: koboMart.code },
        include: { sharedInboxes: { orderBy: { name: 'asc' } } },
      });

    expect(
      workspaceWithInboxes.sharedInboxes.map(({ name, emailAddress }) => ({
        name,
        emailAddress,
      })),
    ).toEqual([
      { name: 'Sales', emailAddress: 'sales@kobomart.com' },
      { name: 'Support', emailAddress: 'support@kobomart.com' },
    ]);
  });

  it('rejects the same address twice in one workspace', async () => {
    await addSharedInbox({
      emailAddress: 'support@kobomart.com',
      name: 'Support',
    });

    await expect(
      addSharedInbox({
        emailAddress: 'support@kobomart.com',
        name: 'Customer care',
      }),
    ).rejects.toMatchObject({ code: PRISMA_CODES.EXISTS_IN_DB });
    expect(await prismaService.sharedInbox.count()).toBe(1);
  });

  it('allows the same address in different workspaces', async () => {
    const zuriBakery = await factory.persist('workspace', () =>
      workspaceFactory.build({ name: 'Zuri Bakery' }),
    );

    await addSharedInbox({ emailAddress: 'hello@example.com' });
    await addSharedInbox({
      workspaceCode: zuriBakery.code,
      emailAddress: 'hello@example.com',
    });

    expect(
      await prismaService.sharedInbox.count({
        where: { emailAddress: 'hello@example.com' },
      }),
    ).toBe(2);
  });

  it('removes inboxes when their workspace is deleted', async () => {
    const admin = await factory.persist('teammate', () =>
      teammateFactory.build({ workspaceCode: koboMart.code }),
    );
    await addSharedInbox({ createdByTeammateId: admin.id });

    await prismaService.workspace.delete({ where: { code: koboMart.code } });

    expect(await prismaService.sharedInbox.count()).toBe(0);
  });

  it('keeps the inbox and clears its creator when the creator is deleted', async () => {
    const admin = await factory.persist('teammate', () =>
      teammateFactory.build({ workspaceCode: koboMart.code }),
    );
    const supportInbox = await addSharedInbox({
      createdByTeammateId: admin.id,
    });

    const creator = await prismaService.teammate.findUniqueOrThrow({
      where: { id: admin.id },
      include: { createdSharedInboxes: true },
    });
    expect(creator.createdSharedInboxes.map(({ id }) => id)).toEqual([
      supportInbox.id,
    ]);

    await prismaService.teammate.delete({ where: { id: admin.id } });

    const remainingInbox = await prismaService.sharedInbox.findUniqueOrThrow({
      where: { id: supportInbox.id },
    });
    expect(remainingInbox.createdByTeammateId).toBeNull();
  });
});
