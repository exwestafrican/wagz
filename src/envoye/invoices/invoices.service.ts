import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Teammate } from '@/generated/prisma/client';
import { InvoiceStatus } from '@/generated/prisma/enums';
import { PrismaService } from '@/prisma/prisma.service';
import { existsInDbError } from '@/common/error-type';
import { INVOICE_CURRENCY } from '@/envoye/invoices/const';
import { InvoiceAccessPolicy } from '@/envoye/invoices/invoice-access.policy';
import { SubmitInvoiceDto } from '@/envoye/invoices/dto/submit-invoice.dto';
import { InvoiceWithDetails } from '@/envoye/invoices/dto/invoice-response.dto';
import { normalizeForComparison } from '@/envoye/invoices/normalize';
import { currentMonthRange } from '@/envoye/invoices/month-range';

const INVOICE_DETAILS = {
  submittedBy: true,
  approvedBy: true,
  rejectedBy: true,
  paidBy: true,
  attachments: { orderBy: { createdAt: 'asc' } },
} satisfies Prisma.InvoiceInclude;

const NEWEST_FIRST = [
  { createdAt: 'desc' },
  { id: 'desc' },
] satisfies Prisma.InvoiceOrderByWithRelationInput[];

export type PageOfInvoices = {
  items: InvoiceWithDetails[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
};

export type InvoiceSummary = {
  pendingCount: number;
  approvedThisMonth: Prisma.Decimal;
  paidThisMonth: Prisma.Decimal;
};

@Injectable()
export class InvoicesService {
  logger = new Logger(InvoicesService.name);

  constructor(
    private readonly prismaService: PrismaService,
    private readonly accessPolicy: InvoiceAccessPolicy,
  ) {}

  async submit(
    teammate: Teammate,
    submission: SubmitInvoiceDto,
  ): Promise<InvoiceWithDetails> {
    const amount = new Prisma.Decimal(submission.amount);
    if (amount.lessThanOrEqualTo(0))
      throw new BadRequestException('amount must be greater than zero');

    try {
      return await this.prismaService.$transaction(async (tx) => {
        const invoice = await tx.invoice.create({
          data: {
            workspaceCode: teammate.workspaceCode,
            submittedById: teammate.id,
            title: submission.title,
            normalizedTitle: normalizeForComparison(submission.title),
            invoiceNumber: submission.invoiceNumber,
            normalizedInvoiceNumber: normalizeForComparison(
              submission.invoiceNumber,
            ),
            amount,
            currency: INVOICE_CURRENCY,
            dueDate: new Date(`${submission.dueDate}T00:00:00.000Z`),
            notes: submission.notes ? submission.notes : null,
          },
        });

        // Only the submitter's own draft files can be attached, and each file only once.
        const attached = await tx.invoiceAttachment.updateMany({
          where: {
            id: { in: submission.attachmentIds },
            workspaceCode: teammate.workspaceCode,
            uploadedById: teammate.id,
            invoiceId: null,
          },
          data: { invoiceId: invoice.id },
        });
        if (attached.count !== submission.attachmentIds.length)
          throw new BadRequestException(
            'One or more attachments could not be found. Upload them again.',
          );

        return tx.invoice.findUniqueOrThrow({
          where: { id: invoice.id },
          include: INVOICE_DETAILS,
        });
      });
    } catch (error) {
      if (existsInDbError(error))
        throw new ConflictException(
          'An invoice with this title and invoice number already exists',
        );
      throw error;
    }
  }

  async submittedBy(
    teammate: Teammate,
    page: number,
    pageSize: number,
  ): Promise<PageOfInvoices> {
    return this.pageOf(
      { workspaceCode: teammate.workspaceCode, submittedById: teammate.id },
      page,
      pageSize,
    );
  }

  async inWorkspace(
    workspaceCode: string,
    status: InvoiceStatus | undefined,
    page: number,
    pageSize: number,
  ): Promise<PageOfInvoices> {
    return this.pageOf({ workspaceCode, status }, page, pageSize);
  }

  // Everything waiting for a decision. Not paged: a reviewer needs to see all of it.
  async pending(workspaceCode: string): Promise<InvoiceWithDetails[]> {
    return this.prismaService.invoice.findMany({
      where: { workspaceCode, status: InvoiceStatus.PENDING },
      include: INVOICE_DETAILS,
      orderBy: NEWEST_FIRST,
    });
  }

  async summary(workspaceCode: string): Promise<InvoiceSummary> {
    const workspace = await this.prismaService.workspace.findUniqueOrThrow({
      where: { code: workspaceCode },
      select: { timezone: true },
    });
    const thisMonth = currentMonthRange(workspace.timezone);
    const withinThisMonth = { gte: thisMonth.start, lt: thisMonth.end };

    const [pendingCount, approved, paid] = await Promise.all([
      this.prismaService.invoice.count({
        where: { workspaceCode, status: InvoiceStatus.PENDING },
      }),
      this.prismaService.invoice.aggregate({
        where: {
          workspaceCode,
          status: InvoiceStatus.APPROVED,
          approvedAt: withinThisMonth,
        },
        _sum: { amount: true },
      }),
      this.prismaService.invoice.aggregate({
        where: {
          workspaceCode,
          status: InvoiceStatus.PAID,
          paidAt: withinThisMonth,
        },
        _sum: { amount: true },
      }),
    ]);

    return {
      pendingCount,
      approvedThisMonth: approved._sum.amount ?? new Prisma.Decimal(0),
      paidThisMonth: paid._sum.amount ?? new Prisma.Decimal(0),
    };
  }

  async visibleTo(
    teammate: Teammate,
    invoiceId: number,
  ): Promise<InvoiceWithDetails> {
    const invoice = await this.findInWorkspace(
      teammate.workspaceCode,
      invoiceId,
    );
    // Same answer as "does not exist" so invoice ids cannot be probed.
    if (!this.accessPolicy.canViewInvoice(teammate, invoice))
      throw new NotFoundException('Invoice not found');
    return invoice;
  }

  async approve(reviewer: Teammate, invoiceId: number) {
    return this.decide(reviewer, invoiceId, InvoiceStatus.PENDING, {
      status: InvoiceStatus.APPROVED,
      approvedById: reviewer.id,
      approvedAt: new Date(),
    });
  }

  async reject(reviewer: Teammate, invoiceId: number) {
    return this.decide(reviewer, invoiceId, InvoiceStatus.PENDING, {
      status: InvoiceStatus.REJECTED,
      rejectedById: reviewer.id,
      rejectedAt: new Date(),
    });
  }

  async markPaid(reviewer: Teammate, invoiceId: number) {
    return this.decide(reviewer, invoiceId, InvoiceStatus.APPROVED, {
      status: InvoiceStatus.PAID,
      paidById: reviewer.id,
      paidAt: new Date(),
    });
  }

  private async decide(
    reviewer: Teammate,
    invoiceId: number,
    expectedStatus: InvoiceStatus,
    decision: Prisma.InvoiceUncheckedUpdateManyInput,
  ): Promise<InvoiceWithDetails> {
    const invoice = await this.findInWorkspace(
      reviewer.workspaceCode,
      invoiceId,
    );
    if (!this.accessPolicy.canDecideOn(reviewer, invoice))
      throw new ForbiddenException('You cannot decide on your own invoice');

    // The status check sits in the update itself so two reviewers cannot both decide.
    const updated = await this.prismaService.invoice.updateMany({
      where: { id: invoice.id, status: expectedStatus },
      data: decision,
    });
    if (updated.count === 0)
      throw new ConflictException(
        `Invoice is ${invoice.status.toLowerCase()} and can no longer be changed this way`,
      );

    this.logger.log(
      `Invoice decided; invoiceId=${invoice.id} from=${expectedStatus} reviewerId=${reviewer.id}`,
    );
    return this.findInWorkspace(reviewer.workspaceCode, invoiceId);
  }

  private async findInWorkspace(
    workspaceCode: string,
    invoiceId: number,
  ): Promise<InvoiceWithDetails> {
    const invoice = await this.prismaService.invoice.findFirst({
      where: { id: invoiceId, workspaceCode },
      include: INVOICE_DETAILS,
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    return invoice;
  }

  private async pageOf(
    where: Prisma.InvoiceWhereInput,
    page: number,
    pageSize: number,
  ): Promise<PageOfInvoices> {
    const [items, totalItems] = await Promise.all([
      this.prismaService.invoice.findMany({
        where,
        include: INVOICE_DETAILS,
        orderBy: NEWEST_FIRST,
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prismaService.invoice.count({ where }),
    ]);
    return {
      items,
      page,
      pageSize,
      totalItems,
      totalPages: Math.ceil(totalItems / pageSize),
    };
  }
}
