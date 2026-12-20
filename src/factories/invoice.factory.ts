import { Factory } from 'fishery';
import { faker } from '@faker-js/faker';
import { Invoice, InvoiceAttachment, Prisma } from '@/generated/prisma/client';
import { InvoiceStatus } from '@/generated/prisma/enums';
import { PrismaService } from '@/prisma/prisma.service';
import { sixCharHumanFriendlyCode } from '@/factories/code-generator';
import { normalizeForComparison } from '@/envoye/invoices/normalize';

const invoiceFactory = Factory.define<Invoice>(({ sequence, params }) => {
  const title = params.title ?? `Consulting ${sequence}`;
  const invoiceNumber = params.invoiceNumber ?? `INV-${1000 + sequence}`;
  return {
    id: sequence,
    workspaceCode: sixCharHumanFriendlyCode(),
    submittedById: sequence,
    title,
    normalizedTitle: normalizeForComparison(title),
    invoiceNumber,
    normalizedInvoiceNumber: normalizeForComparison(invoiceNumber),
    amount: new Prisma.Decimal('1850.50'),
    currency: 'NGN',
    dueDate: new Date('2027-04-15T00:00:00.000Z'),
    notes: null,
    status: InvoiceStatus.PENDING,
    approvedById: null,
    approvedAt: null,
    rejectedById: null,
    rejectedAt: null,
    paidById: null,
    paidAt: null,
    createdAt: faker.date.recent(),
    updatedAt: new Date(),
  };
});

export const invoiceAttachmentFactory = Factory.define<InvoiceAttachment>(
  () => {
    const id = faker.string.uuid();
    return {
      id,
      workspaceCode: sixCharHumanFriendlyCode(),
      uploadedById: 1,
      invoiceId: null,
      fileName: 'invoice.pdf',
      contentType: 'application/pdf',
      sizeInBytes: 1024,
      storagePath: `invoices/${id}.pdf`,
      createdAt: new Date(),
    };
  },
);

export async function persistInvoice(
  prismaService: PrismaService,
  invoice: Invoice,
) {
  await prismaService.invoice.create({ data: invoice });
}

export async function persistInvoiceAttachment(
  prismaService: PrismaService,
  attachment: InvoiceAttachment,
) {
  await prismaService.invoiceAttachment.create({ data: attachment });
}

export default invoiceFactory;
