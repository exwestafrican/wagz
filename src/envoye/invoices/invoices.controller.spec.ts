import { HttpStatus, INestApplication } from '@nestjs/common';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { subHours } from 'date-fns';
import request from 'supertest';
import RequestUser from '@/auth/domain/request-user';
import FeatureFlagManager from '@/envoye/feature-flag/manager';
import {
  INVOICES_FEATURE_KEY,
  InvoicesEndpoints,
} from '@/envoye/invoices/const';
import {
  InvoiceAttachmentResponseDto,
  InvoiceResponseDto,
  InvoiceSummaryResponseDto,
  PagedInvoicesResponseDto,
} from '@/envoye/invoices/dto/invoice-response.dto';
import { InvoiceAccessPolicy } from '@/envoye/invoices/invoice-access.policy';
import { InvoiceAttachmentsService } from '@/envoye/invoices/invoice-attachments.service';
import { InvoicesController } from '@/envoye/invoices/invoices.controller';
import { InvoicesService } from '@/envoye/invoices/invoices.service';
import Factory, { PersistStrategy } from '@/factories/factory';
import featureFlagFactory from '@/factories/feature-flag.factory';
import invoiceFactory, {
  invoiceAttachmentFactory,
} from '@/factories/invoice.factory';
import teammateFactory from '@/factories/teammate.factory';
import {
  FeatureFlagStatus,
  Invoice,
  Prisma,
  Teammate,
  Workspace,
} from '@/generated/prisma/client';
import { InvoiceStatus } from '@/generated/prisma/enums';
import { PermissionService } from '@/permission/permission.service';
import { RoleService } from '@/permission/role/role.service';
import { ROLES } from '@/permission/types';
import { PrismaService } from '@/prisma/prisma.service';
import { DiskStorage } from '@/storage/disk-storage';
import { FileStore } from '@/storage/file-store';
import { UploadSubdirectory } from '@/storage/image-store';
import { imageBytes } from '@/storage/test.common';
import getHttpServer from '@/test-helpers/get-http-server';
import { resetDb } from '@/test-helpers/rest-db';
import {
  createTestApp,
  TestControllerModuleWithAuthUser,
} from '@/test-helpers/test-app';
import { setupWorkspaceWithTeammate } from '@/test-helpers/workspace-helpers';

const PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF');

describe('InvoicesController', () => {
  let requestUser: RequestUser;
  let app: INestApplication;
  let prismaService: PrismaService;
  let factory: PersistStrategy;
  let uploadDirectory: string;
  let workspace: Workspace;
  let me: Teammate;

  beforeEach(async () => {
    requestUser = RequestUser.of('laura@useEnvoye.com');
    uploadDirectory = await mkdtemp(join(tmpdir(), 'invoice-uploads-'));
    const module = await TestControllerModuleWithAuthUser({
      controllers: [InvoicesController],
      providers: [
        InvoicesService,
        InvoiceAttachmentsService,
        InvoiceAccessPolicy,
        PermissionService,
        RoleService,
        FeatureFlagManager,
        { provide: FileStore, useValue: new DiskStorage(uploadDirectory) },
      ],
    }).with(requestUser);
    app = await createTestApp(module);
    prismaService = app.get<PrismaService>(PrismaService);
    factory = Factory.createStrategy(prismaService);
  });

  afterEach(async () => {
    await resetDb(prismaService);
    await app.close();
    await rm(uploadDirectory, { recursive: true, force: true });
  });

  async function turnInvoicesOn() {
    await factory.persist('featureFlag', () =>
      featureFlagFactory.build({
        key: INVOICES_FEATURE_KEY,
        status: FeatureFlagStatus.GLOBAL,
      }),
    );
  }

  async function signInAs(role: string, invoicesEnabled = true) {
    const setup = await setupWorkspaceWithTeammate(
      factory,
      teammateFactory.build({ email: requestUser.email, groups: [role] }),
    );
    workspace = setup.workspace;
    me = setup.teammate;
    if (invoicesEnabled) await turnInvoicesOn();
  }

  const signInAsReviewer = () => signInAs(ROLES.WorkspaceAdmin.code);
  const signInAsMember = () => signInAs(ROLES.WorkspaceMember.code);

  function addTeammate(role: string = ROLES.WorkspaceMember.code) {
    return factory.persist('teammate', () =>
      teammateFactory.build({ workspaceCode: workspace.code, groups: [role] }),
    );
  }

  function addInvoice(submitter: Teammate, overrides: Partial<Invoice> = {}) {
    return factory.persist('invoice', () =>
      invoiceFactory.build({
        workspaceCode: workspace.code,
        submittedById: submitter.id,
        ...overrides,
      }),
    );
  }

  function call(method: 'get' | 'post' | 'delete', path: string) {
    return request(getHttpServer(app))
      [method](path)
      .query({ workspaceCode: workspace.code })
      .set('Authorization', 'Bearer test-token');
  }

  async function uploadPdf(fileName = 'invoice-march.pdf') {
    const response = await call('post', InvoicesEndpoints.ATTACHMENTS)
      .attach('file', PDF_BYTES, fileName)
      .expect(HttpStatus.CREATED);
    return response.body as InvoiceAttachmentResponseDto;
  }

  function submission(attachmentIds: string[], overrides: object = {}) {
    return {
      title: 'March consulting',
      invoiceNumber: 'INV-1042',
      amount: '1850.50',
      dueDate: '2027-04-15',
      notes: 'Thanks!',
      attachmentIds,
      ...overrides,
    };
  }

  describe('uploading attachments', () => {
    beforeEach(signInAsMember);

    it('keeps an uploaded pdf as a draft that belongs to the uploader', async () => {
      const uploaded = await uploadPdf();

      expect(uploaded).toEqual({
        id: uploaded.id,
        fileName: 'invoice-march.pdf',
        contentType: 'application/pdf',
        sizeInBytes: PDF_BYTES.length,
      });
      const stored = await prismaService.invoiceAttachment.findUniqueOrThrow({
        where: { id: uploaded.id },
      });
      expect(stored).toMatchObject({
        workspaceCode: workspace.code,
        uploadedById: me.id,
        invoiceId: null,
      });
      expect(existsSync(join(uploadDirectory, stored.storagePath))).toBe(true);
    });

    it('accepts a png', async () => {
      const response = await call('post', InvoicesEndpoints.ATTACHMENTS)
        .attach('file', await imageBytes('png'), 'timesheet.png')
        .expect(HttpStatus.CREATED);

      expect(
        (response.body as InvoiceAttachmentResponseDto).contentType,
      ).toEqual('image/png');
    });

    it('rejects a file that is not a pdf, png or jpg', async () => {
      await call('post', InvoicesEndpoints.ATTACHMENTS)
        .attach('file', Buffer.from('just some text'), 'notes.pdf')
        .expect(HttpStatus.BAD_REQUEST);

      await call('post', InvoicesEndpoints.ATTACHMENTS)
        .attach('file', await imageBytes('webp'), 'photo.webp')
        .expect(HttpStatus.BAD_REQUEST);
    });

    it('rejects a request with no file', async () => {
      await call('post', InvoicesEndpoints.ATTACHMENTS).expect(
        HttpStatus.BAD_REQUEST,
      );
    });

    it('deletes a draft and its file when it is removed', async () => {
      const uploaded = await uploadPdf();
      const stored = await prismaService.invoiceAttachment.findUniqueOrThrow({
        where: { id: uploaded.id },
      });

      await call('delete', InvoicesEndpoints.attachment(uploaded.id)).expect(
        HttpStatus.NO_CONTENT,
      );

      expect(await prismaService.invoiceAttachment.count()).toEqual(0);
      expect(existsSync(join(uploadDirectory, stored.storagePath))).toBe(false);
    });

    it('does not let a teammate remove a file someone else uploaded', async () => {
      const colleague = await addTeammate();
      const theirDraft = await factory.persist('invoiceAttachment', () =>
        invoiceAttachmentFactory.build({
          workspaceCode: workspace.code,
          uploadedById: colleague.id,
        }),
      );

      await call('delete', InvoicesEndpoints.attachment(theirDraft.id)).expect(
        HttpStatus.NOT_FOUND,
      );
      expect(await prismaService.invoiceAttachment.count()).toEqual(1);
    });

    it('locks a file once its invoice is submitted', async () => {
      const uploaded = await uploadPdf();
      await call('post', InvoicesEndpoints.INVOICES)
        .send(submission([uploaded.id]))
        .expect(HttpStatus.CREATED);

      await call('delete', InvoicesEndpoints.attachment(uploaded.id)).expect(
        HttpStatus.CONFLICT,
      );
    });
  });

  describe('opening attachments', () => {
    it('lets the uploader open their own draft', async () => {
      await signInAsMember();
      const uploaded = await uploadPdf();

      const response = await call(
        'get',
        InvoicesEndpoints.attachmentContent(uploaded.id),
      )
        .buffer(true)
        .parse((res, done) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => done(null, Buffer.concat(chunks)));
        })
        .expect(HttpStatus.OK);

      expect(response.headers['content-type']).toContain('application/pdf');
      expect((response.body as Buffer).equals(PDF_BYTES)).toBe(true);
    });

    it("does not let a member open a colleague's invoice file", async () => {
      await signInAsMember();
      const colleague = await addTeammate();
      const theirInvoice = await addInvoice(colleague);
      const theirFile = await factory.persist('invoiceAttachment', () =>
        invoiceAttachmentFactory.build({
          workspaceCode: workspace.code,
          uploadedById: colleague.id,
          invoiceId: theirInvoice.id,
        }),
      );

      await call(
        'get',
        InvoicesEndpoints.attachmentContent(theirFile.id),
      ).expect(HttpStatus.NOT_FOUND);
    });

    it('lets a reviewer open the file on any invoice in the workspace', async () => {
      await signInAsReviewer();
      const colleague = await addTeammate();
      const theirInvoice = await addInvoice(colleague);
      const stored = await app
        .get(FileStore)
        .storeDocument(PDF_BYTES, UploadSubdirectory.INVOICES);
      const theirFile = await factory.persist('invoiceAttachment', () =>
        invoiceAttachmentFactory.build({
          workspaceCode: workspace.code,
          uploadedById: colleague.id,
          invoiceId: theirInvoice.id,
          storagePath: stored.path,
        }),
      );

      await call(
        'get',
        InvoicesEndpoints.attachmentContent(theirFile.id),
      ).expect(HttpStatus.OK);
    });
  });

  describe('submitting an invoice', () => {
    beforeEach(signInAsMember);

    it('creates a pending invoice with its files attached', async () => {
      const first = await uploadPdf('invoice-march.pdf');
      const second = await uploadPdf('receipt.pdf');

      const response = await call('post', InvoicesEndpoints.INVOICES)
        .send(submission([first.id, second.id]))
        .expect(HttpStatus.CREATED);

      const invoice = response.body as InvoiceResponseDto;
      expect(invoice).toMatchObject({
        title: 'March consulting',
        invoiceNumber: 'INV-1042',
        amount: '1850.50',
        currency: 'NGN',
        dueDate: '2027-04-15',
        notes: 'Thanks!',
        status: InvoiceStatus.PENDING,
        submittedBy: { id: me.id },
      });
      expect(invoice.attachments.map((file) => file.id).sort()).toEqual(
        [first.id, second.id].sort(),
      );
      const stored = await prismaService.invoice.findUniqueOrThrow({
        where: { id: invoice.id },
      });
      expect(stored).toMatchObject({
        workspaceCode: workspace.code,
        submittedById: me.id,
      });
      expect(stored.amount.equals(new Prisma.Decimal('1850.50'))).toBe(true);
    });

    it('accepts an invoice without notes', async () => {
      const uploaded = await uploadPdf();

      const response = await call('post', InvoicesEndpoints.INVOICES)
        .send(submission([uploaded.id], { notes: undefined }))
        .expect(HttpStatus.CREATED);

      expect((response.body as InvoiceResponseDto).notes).toBeNull();
    });

    test.each([
      ['no attachments', { attachmentIds: [] }],
      ['a missing title', { title: '   ' }],
      ['a missing invoice number', { invoiceNumber: '' }],
      ['an amount of zero', { amount: '0' }],
      ['an amount with three decimals', { amount: '10.505' }],
      ['a negative amount', { amount: '-5' }],
      ['a missing due date', { dueDate: undefined }],
      ['a due date that is not a real day', { dueDate: '2027-02-31' }],
    ])('rejects %s', async (_reason, overrides) => {
      const uploaded = await uploadPdf();

      await call('post', InvoicesEndpoints.INVOICES)
        .send(submission([uploaded.id], overrides))
        .expect(HttpStatus.BAD_REQUEST);

      expect(await prismaService.invoice.count()).toEqual(0);
    });

    it("rejects a file that is not the submitter's own draft", async () => {
      const colleague = await addTeammate();
      const theirDraft = await factory.persist('invoiceAttachment', () =>
        invoiceAttachmentFactory.build({
          workspaceCode: workspace.code,
          uploadedById: colleague.id,
        }),
      );

      await call('post', InvoicesEndpoints.INVOICES)
        .send(submission([theirDraft.id]))
        .expect(HttpStatus.BAD_REQUEST);

      expect(await prismaService.invoice.count()).toEqual(0);
    });

    it('rejects a second invoice with the same title and number, ignoring capitals and spacing', async () => {
      await call('post', InvoicesEndpoints.INVOICES)
        .send(submission([(await uploadPdf()).id]))
        .expect(HttpStatus.CREATED);

      await call('post', InvoicesEndpoints.INVOICES)
        .send(
          submission([(await uploadPdf()).id], {
            title: '  march   CONSULTING ',
            invoiceNumber: 'inv-1042 ',
          }),
        )
        .expect(HttpStatus.CONFLICT);
    });

    it('allows the same invoice number under a different title', async () => {
      await call('post', InvoicesEndpoints.INVOICES)
        .send(submission([(await uploadPdf()).id]))
        .expect(HttpStatus.CREATED);

      await call('post', InvoicesEndpoints.INVOICES)
        .send(
          submission([(await uploadPdf()).id], { title: 'April consulting' }),
        )
        .expect(HttpStatus.CREATED);
    });
  });

  describe('who can use invoices', () => {
    it('refuses a workspace that does not have invoices switched on', async () => {
      await signInAs(ROLES.WorkspaceAdmin.code, false);

      await call('get', InvoicesEndpoints.MINE).expect(HttpStatus.FORBIDDEN);
      await call('get', InvoicesEndpoints.PENDING).expect(HttpStatus.FORBIDDEN);
    });

    it('refuses someone who is not in the workspace', async () => {
      await signInAsReviewer();

      await request(getHttpServer(app))
        .get(InvoicesEndpoints.MINE)
        .query({ workspaceCode: 'zzzzzz' })
        .set('Authorization', 'Bearer test-token')
        .expect(HttpStatus.FORBIDDEN);
    });

    it('refuses a request with no auth token', async () => {
      await signInAsReviewer();

      await request(getHttpServer(app))
        .get(InvoicesEndpoints.MINE)
        .query({ workspaceCode: workspace.code })
        .expect(HttpStatus.UNAUTHORIZED);
    });

    it('keeps the reviewer-only endpoints away from members', async () => {
      await signInAsMember();
      const colleague = await addTeammate();
      const theirInvoice = await addInvoice(colleague);

      await call('get', InvoicesEndpoints.INVOICES).expect(
        HttpStatus.FORBIDDEN,
      );
      await call('get', InvoicesEndpoints.PENDING).expect(HttpStatus.FORBIDDEN);
      await call('get', InvoicesEndpoints.SUMMARY).expect(HttpStatus.FORBIDDEN);
      await call('post', InvoicesEndpoints.approve(theirInvoice.id)).expect(
        HttpStatus.FORBIDDEN,
      );
      await call('post', InvoicesEndpoints.reject(theirInvoice.id)).expect(
        HttpStatus.FORBIDDEN,
      );
      await call('post', InvoicesEndpoints.markPaid(theirInvoice.id)).expect(
        HttpStatus.FORBIDDEN,
      );
    });
  });

  describe('listing invoices', () => {
    it('shows a member only their own invoices, in pages, newest first', async () => {
      await signInAsMember();
      const colleague = await addTeammate();
      await addInvoice(colleague);
      const oldest = await addInvoice(me, {
        createdAt: new Date('2027-01-01'),
      });
      const middle = await addInvoice(me, {
        createdAt: new Date('2027-02-01'),
      });
      const newest = await addInvoice(me, {
        createdAt: new Date('2027-03-01'),
      });

      const firstPage = (
        await call('get', InvoicesEndpoints.MINE)
          .query({ page: 1, pageSize: 2 })
          .expect(HttpStatus.OK)
      ).body as PagedInvoicesResponseDto;
      const secondPage = (
        await call('get', InvoicesEndpoints.MINE)
          .query({ page: 2, pageSize: 2 })
          .expect(HttpStatus.OK)
      ).body as PagedInvoicesResponseDto;

      expect(firstPage).toMatchObject({
        page: 1,
        pageSize: 2,
        totalItems: 3,
        totalPages: 2,
      });
      expect(firstPage.items.map((invoice) => invoice.id)).toEqual([
        newest.id,
        middle.id,
      ]);
      expect(secondPage.items.map((invoice) => invoice.id)).toEqual([
        oldest.id,
      ]);
    });

    it('does not tell a member who approved their invoice', async () => {
      await signInAsMember();
      const reviewer = await addTeammate(ROLES.WorkspaceAdmin.code);
      await addInvoice(me, {
        status: InvoiceStatus.APPROVED,
        approvedById: reviewer.id,
        approvedAt: new Date(),
      });

      const page = (
        await call('get', InvoicesEndpoints.MINE).expect(HttpStatus.OK)
      ).body as PagedInvoicesResponseDto;

      expect(page.items[0].status).toEqual(InvoiceStatus.APPROVED);
      expect(page.items[0].approvedAt).not.toBeNull();
      expect(page.items[0].approvedBy).toBeNull();
    });

    it('shows a reviewer every invoice in the workspace and who approved it', async () => {
      await signInAsReviewer();
      const colleague = await addTeammate();
      const otherReviewer = await addTeammate(ROLES.WorkspaceAdmin.code);
      await addInvoice(me);
      const approved = await addInvoice(colleague, {
        status: InvoiceStatus.APPROVED,
        approvedById: otherReviewer.id,
        approvedAt: new Date(),
      });

      const page = (
        await call('get', InvoicesEndpoints.INVOICES).expect(HttpStatus.OK)
      ).body as PagedInvoicesResponseDto;

      expect(page.totalItems).toEqual(2);
      const approvedInvoice = page.items.find(
        (invoice) => invoice.id === approved.id,
      );
      expect(approvedInvoice?.approvedBy?.id).toEqual(otherReviewer.id);
      expect(approvedInvoice?.submittedBy.id).toEqual(colleague.id);
    });

    it('filters by status', async () => {
      await signInAsReviewer();
      const colleague = await addTeammate();
      await addInvoice(colleague);
      const paid = await addInvoice(colleague, {
        status: InvoiceStatus.PAID,
        paidAt: new Date(),
      });

      const page = (
        await call('get', InvoicesEndpoints.INVOICES)
          .query({ status: InvoiceStatus.PAID })
          .expect(HttpStatus.OK)
      ).body as PagedInvoicesResponseDto;

      expect(page.items.map((invoice) => invoice.id)).toEqual([paid.id]);
      await call('get', InvoicesEndpoints.INVOICES)
        .query({ status: 'LOST' })
        .expect(HttpStatus.BAD_REQUEST);
    });

    it('lists everything pending for a reviewer', async () => {
      await signInAsReviewer();
      const colleague = await addTeammate();
      const pending = await addInvoice(colleague);
      await addInvoice(colleague, { status: InvoiceStatus.REJECTED });

      const invoices = (
        await call('get', InvoicesEndpoints.PENDING).expect(HttpStatus.OK)
      ).body as InvoiceResponseDto[];

      expect(invoices.map((invoice) => invoice.id)).toEqual([pending.id]);
    });

    it('does not leak invoices from another workspace', async () => {
      await signInAsReviewer();
      const elsewhere = await setupWorkspaceWithTeammate(
        factory,
        teammateFactory.build(),
      );
      const theirInvoice = await factory.persist('invoice', () =>
        invoiceFactory.build({
          workspaceCode: elsewhere.workspace.code,
          submittedById: elsewhere.teammate.id,
        }),
      );

      const page = (
        await call('get', InvoicesEndpoints.INVOICES).expect(HttpStatus.OK)
      ).body as PagedInvoicesResponseDto;

      expect(page.totalItems).toEqual(0);
      await call('get', InvoicesEndpoints.invoice(theirInvoice.id)).expect(
        HttpStatus.NOT_FOUND,
      );
      await call('post', InvoicesEndpoints.approve(theirInvoice.id)).expect(
        HttpStatus.NOT_FOUND,
      );
    });
  });

  describe('summary', () => {
    it('counts what is pending and totals what was approved and paid this month', async () => {
      await signInAsReviewer();
      const colleague = await addTeammate();
      const now = new Date();
      const lastYear = new Date(now.getFullYear() - 1, 0, 15);
      await addInvoice(colleague);
      await addInvoice(colleague);
      await addInvoice(colleague, {
        status: InvoiceStatus.APPROVED,
        approvedAt: now,
        amount: new Prisma.Decimal('1000.25'),
      });
      await addInvoice(colleague, {
        status: InvoiceStatus.APPROVED,
        approvedAt: now,
        amount: new Prisma.Decimal('500.25'),
      });
      await addInvoice(colleague, {
        status: InvoiceStatus.APPROVED,
        approvedAt: lastYear,
        amount: new Prisma.Decimal('9999'),
      });
      // approved this month too, but it has since been paid
      await addInvoice(colleague, {
        status: InvoiceStatus.PAID,
        approvedAt: now,
        paidAt: now,
        amount: new Prisma.Decimal('300'),
      });
      await addInvoice(colleague, {
        status: InvoiceStatus.PAID,
        paidAt: lastYear,
        amount: new Prisma.Decimal('7777'),
      });

      const summary = (
        await call('get', InvoicesEndpoints.SUMMARY).expect(HttpStatus.OK)
      ).body as InvoiceSummaryResponseDto;

      expect(summary).toEqual({
        pendingCount: 2,
        approvedThisMonth: '1500.50',
        paidThisMonth: '300.00',
        currency: 'NGN',
      });
    });
  });

  describe('invoice details', () => {
    it('shows a member their own invoice', async () => {
      await signInAsMember();
      const mine = await addInvoice(me, { notes: 'Net 30' });

      const invoice = (
        await call('get', InvoicesEndpoints.invoice(mine.id)).expect(
          HttpStatus.OK,
        )
      ).body as InvoiceResponseDto;

      expect(invoice).toMatchObject({ id: mine.id, notes: 'Net 30' });
    });

    it("hides a colleague's invoice from a member", async () => {
      await signInAsMember();
      const colleague = await addTeammate();
      const theirs = await addInvoice(colleague);

      await call('get', InvoicesEndpoints.invoice(theirs.id)).expect(
        HttpStatus.NOT_FOUND,
      );
    });
  });

  describe('deciding on an invoice', () => {
    let colleague: Teammate;

    beforeEach(async () => {
      await signInAsReviewer();
      colleague = await addTeammate();
    });

    it('approves a pending invoice and records who did it', async () => {
      const pending = await addInvoice(colleague);

      const invoice = (
        await call('post', InvoicesEndpoints.approve(pending.id)).expect(
          HttpStatus.OK,
        )
      ).body as InvoiceResponseDto;

      expect(invoice.status).toEqual(InvoiceStatus.APPROVED);
      expect(invoice.approvedBy?.id).toEqual(me.id);
      expect(invoice.approvedAt).not.toBeNull();
    });

    it('rejects a pending invoice and records who did it', async () => {
      const pending = await addInvoice(colleague);

      const invoice = (
        await call('post', InvoicesEndpoints.reject(pending.id)).expect(
          HttpStatus.OK,
        )
      ).body as InvoiceResponseDto;

      expect(invoice.status).toEqual(InvoiceStatus.REJECTED);
      expect(invoice.rejectedBy?.id).toEqual(me.id);
    });

    it('marks an approved invoice as paid and records who did it', async () => {
      const approved = await addInvoice(colleague, {
        status: InvoiceStatus.APPROVED,
        approvedAt: new Date(),
      });

      const invoice = (
        await call('post', InvoicesEndpoints.markPaid(approved.id)).expect(
          HttpStatus.OK,
        )
      ).body as InvoiceResponseDto;

      expect(invoice.status).toEqual(InvoiceStatus.PAID);
      expect(invoice.paidBy?.id).toEqual(me.id);
      expect(invoice.paidAt).not.toBeNull();
    });

    it('does not let a reviewer decide on their own invoice', async () => {
      const mine = await addInvoice(me);
      const myApproved = await addInvoice(me, {
        status: InvoiceStatus.APPROVED,
      });

      await call('post', InvoicesEndpoints.approve(mine.id)).expect(
        HttpStatus.FORBIDDEN,
      );
      await call('post', InvoicesEndpoints.reject(mine.id)).expect(
        HttpStatus.FORBIDDEN,
      );
      await call('post', InvoicesEndpoints.markPaid(myApproved.id)).expect(
        HttpStatus.FORBIDDEN,
      );
      const untouched = await prismaService.invoice.findUniqueOrThrow({
        where: { id: mine.id },
      });
      expect(untouched.status).toEqual(InvoiceStatus.PENDING);
    });

    it('does not change an invoice that was already decided', async () => {
      const rejected = await addInvoice(colleague, {
        status: InvoiceStatus.REJECTED,
      });
      const paid = await addInvoice(colleague, { status: InvoiceStatus.PAID });

      await call('post', InvoicesEndpoints.approve(rejected.id)).expect(
        HttpStatus.CONFLICT,
      );
      await call('post', InvoicesEndpoints.reject(paid.id)).expect(
        HttpStatus.CONFLICT,
      );
    });

    it('only marks an invoice paid once it has been approved', async () => {
      const pending = await addInvoice(colleague);

      await call('post', InvoicesEndpoints.markPaid(pending.id)).expect(
        HttpStatus.CONFLICT,
      );
    });
  });

  describe('clearing abandoned drafts', () => {
    it('deletes drafts older than a day and keeps everything else', async () => {
      await signInAsMember();
      const store = app.get(FileStore);
      const storedOld = await store.storeDocument(
        PDF_BYTES,
        UploadSubdirectory.INVOICES,
      );
      const abandoned = await factory.persist('invoiceAttachment', () =>
        invoiceAttachmentFactory.build({
          workspaceCode: workspace.code,
          uploadedById: me.id,
          storagePath: storedOld.path,
          createdAt: subHours(new Date(), 25),
        }),
      );
      const recent = await factory.persist('invoiceAttachment', () =>
        invoiceAttachmentFactory.build({
          workspaceCode: workspace.code,
          uploadedById: me.id,
          createdAt: subHours(new Date(), 2),
        }),
      );
      const submittedInvoice = await addInvoice(me);
      const submitted = await factory.persist('invoiceAttachment', () =>
        invoiceAttachmentFactory.build({
          workspaceCode: workspace.code,
          uploadedById: me.id,
          invoiceId: submittedInvoice.id,
          createdAt: subHours(new Date(), 48),
        }),
      );

      const deleted = await app
        .get(InvoiceAttachmentsService)
        .deleteAbandonedDrafts();

      expect(deleted).toEqual(1);
      const remaining = await prismaService.invoiceAttachment.findMany();
      expect(remaining.map((file) => file.id).sort()).toEqual(
        [recent.id, submitted.id].sort(),
      );
      expect(remaining.map((file) => file.id)).not.toContain(abandoned.id);
      expect(existsSync(join(uploadDirectory, storedOld.path))).toBe(false);
    });
  });
});
