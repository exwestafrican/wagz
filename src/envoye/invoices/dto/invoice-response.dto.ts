import { ApiProperty } from '@nestjs/swagger';
import {
  Invoice,
  InvoiceAttachment,
  Teammate,
} from '@/generated/prisma/client';
import { InvoiceStatus } from '@/generated/prisma/enums';

export class InvoiceTeammateDto {
  @ApiProperty()
  id: number;

  @ApiProperty()
  firstName: string;

  @ApiProperty()
  lastName: string;

  @ApiProperty()
  username: string;
}

export class InvoiceAttachmentResponseDto {
  @ApiProperty({ description: 'Attachment id' })
  id: string;

  @ApiProperty({ example: 'invoice-march.pdf' })
  fileName: string;

  @ApiProperty({ example: 'application/pdf' })
  contentType: string;

  @ApiProperty()
  sizeInBytes: number;
}

export class InvoiceResponseDto {
  @ApiProperty()
  id: number;

  @ApiProperty({ example: 'INV-1042' })
  invoiceNumber: string;

  @ApiProperty()
  title: string;

  @ApiProperty({ description: 'Amount exactly as written', example: '1850.50' })
  amount: string;

  @ApiProperty({ example: 'NGN' })
  currency: string;

  @ApiProperty({ example: '2027-04-15' })
  dueDate: string;

  @ApiProperty({ nullable: true, type: String })
  notes: string | null;

  @ApiProperty({ enum: InvoiceStatus })
  status: InvoiceStatus;

  @ApiProperty()
  submittedAt: Date;

  @ApiProperty({ type: InvoiceTeammateDto })
  submittedBy: InvoiceTeammateDto;

  @ApiProperty({ nullable: true, type: Date })
  approvedAt: Date | null;

  @ApiProperty({ nullable: true, type: Date })
  rejectedAt: Date | null;

  @ApiProperty({ nullable: true, type: Date })
  paidAt: Date | null;

  @ApiProperty({
    nullable: true,
    type: InvoiceTeammateDto,
    description: 'Only filled in for reviewers',
  })
  approvedBy: InvoiceTeammateDto | null;

  @ApiProperty({
    nullable: true,
    type: InvoiceTeammateDto,
    description: 'Only filled in for reviewers',
  })
  rejectedBy: InvoiceTeammateDto | null;

  @ApiProperty({
    nullable: true,
    type: InvoiceTeammateDto,
    description: 'Only filled in for reviewers',
  })
  paidBy: InvoiceTeammateDto | null;

  @ApiProperty({ type: [InvoiceAttachmentResponseDto] })
  attachments: InvoiceAttachmentResponseDto[];
}

export class PagedInvoicesResponseDto {
  @ApiProperty({ type: [InvoiceResponseDto] })
  items: InvoiceResponseDto[];

  @ApiProperty()
  page: number;

  @ApiProperty()
  pageSize: number;

  @ApiProperty()
  totalItems: number;

  @ApiProperty()
  totalPages: number;
}

export class InvoiceSummaryResponseDto {
  @ApiProperty({ description: 'Invoices waiting for a decision right now' })
  pendingCount: number;

  @ApiProperty({
    description: 'Total approved this month and not yet paid',
    example: '12400.00',
  })
  approvedThisMonth: string;

  @ApiProperty({
    description: 'Total marked as paid this month',
    example: '8100.00',
  })
  paidThisMonth: string;

  @ApiProperty({ example: 'NGN' })
  currency: string;
}

export type InvoiceWithDetails = Invoice & {
  submittedBy: Teammate;
  approvedBy: Teammate | null;
  rejectedBy: Teammate | null;
  paidBy: Teammate | null;
  attachments: InvoiceAttachment[];
};

function toInvoiceTeammate(teammate: Teammate | null) {
  if (!teammate) return null;
  return {
    id: teammate.id,
    firstName: teammate.firstName,
    lastName: teammate.lastName,
    username: teammate.username,
  };
}

export function toAttachmentResponse(
  attachment: InvoiceAttachment,
): InvoiceAttachmentResponseDto {
  return {
    id: attachment.id,
    fileName: attachment.fileName,
    contentType: attachment.contentType,
    sizeInBytes: attachment.sizeInBytes,
  };
}

export function toInvoiceResponse(
  invoice: InvoiceWithDetails,
  options: { includeWhoDecided: boolean },
): InvoiceResponseDto {
  const decider = (teammate: Teammate | null) =>
    options.includeWhoDecided ? toInvoiceTeammate(teammate) : null;

  return {
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    title: invoice.title,
    amount: invoice.amount.toFixed(2),
    currency: invoice.currency,
    dueDate: invoice.dueDate.toISOString().slice(0, 10),
    notes: invoice.notes,
    status: invoice.status,
    submittedAt: invoice.createdAt,
    submittedBy: toInvoiceTeammate(invoice.submittedBy)!,
    approvedAt: invoice.approvedAt,
    rejectedAt: invoice.rejectedAt,
    paidAt: invoice.paidAt,
    approvedBy: decider(invoice.approvedBy),
    rejectedBy: decider(invoice.rejectedBy),
    paidBy: decider(invoice.paidBy),
    attachments: invoice.attachments.map(toAttachmentResponse),
  };
}
