import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { subHours } from 'date-fns';
import { basename } from 'node:path';
import { InvoiceAttachment, Teammate } from '@/generated/prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { FileStore } from '@/storage/file-store';
import { UploadSubdirectory } from '@/storage/image-store';
import {
  DRAFT_ATTACHMENT_LIFETIME_HOURS,
  MAX_DRAFT_ATTACHMENTS_PER_TEAMMATE,
} from '@/envoye/invoices/const';
import { InvoiceAccessPolicy } from '@/envoye/invoices/invoice-access.policy';

const MAX_FILE_NAME_LENGTH = 255;

export type AttachmentContent = {
  attachment: InvoiceAttachment;
  bytes: Buffer;
};

@Injectable()
export class InvoiceAttachmentsService {
  logger = new Logger(InvoiceAttachmentsService.name);

  constructor(
    private readonly prismaService: PrismaService,
    private readonly fileStore: FileStore,
    private readonly accessPolicy: InvoiceAccessPolicy,
  ) {}

  // Saves the file as a draft: it belongs to the teammate, and to no invoice yet.
  async uploadDraft(
    teammate: Teammate,
    fileBytes: Buffer,
    originalName: string,
  ): Promise<InvoiceAttachment> {
    const draftCount = await this.prismaService.invoiceAttachment.count({
      where: {
        workspaceCode: teammate.workspaceCode,
        uploadedById: teammate.id,
        invoiceId: null,
      },
    });
    if (draftCount >= MAX_DRAFT_ATTACHMENTS_PER_TEAMMATE)
      throw new BadRequestException(
        'Too many files waiting to be submitted. Remove some and try again.',
      );

    const storedFile = await this.fileStore.storeDocument(
      fileBytes,
      UploadSubdirectory.INVOICES,
    );
    try {
      return await this.prismaService.invoiceAttachment.create({
        data: {
          id: storedFile.uuid,
          workspaceCode: teammate.workspaceCode,
          uploadedById: teammate.id,
          fileName: this.safeFileName(originalName),
          contentType: storedFile.contentType,
          sizeInBytes: storedFile.sizeInBytes,
          storagePath: storedFile.path,
        },
      });
    } catch (error) {
      await this.fileStore.deleteFile(storedFile.path);
      throw error;
    }
  }

  async deleteDraft(teammate: Teammate, attachmentId: string): Promise<void> {
    const attachment = await this.prismaService.invoiceAttachment.findFirst({
      where: {
        id: attachmentId,
        workspaceCode: teammate.workspaceCode,
        uploadedById: teammate.id,
      },
    });
    if (!attachment) throw new NotFoundException('Attachment not found');
    if (attachment.invoiceId !== null)
      throw new ConflictException(
        'Files on a submitted invoice cannot be removed',
      );

    await this.remove(attachment);
  }

  async contentVisibleTo(
    teammate: Teammate,
    attachmentId: string,
  ): Promise<AttachmentContent> {
    const attachment = await this.prismaService.invoiceAttachment.findFirst({
      where: { id: attachmentId, workspaceCode: teammate.workspaceCode },
      include: { invoice: true },
    });
    if (!attachment) throw new NotFoundException('Attachment not found');

    const canView = attachment.invoice
      ? this.accessPolicy.canViewInvoice(teammate, attachment.invoice)
      : attachment.uploadedById === teammate.id; // a draft is only its uploader's
    if (!canView) throw new NotFoundException('Attachment not found');

    return {
      attachment,
      bytes: await this.fileStore.readFile(attachment.storagePath),
    };
  }

  // Clears out files that were uploaded but whose invoice was never submitted.
  async deleteAbandonedDrafts(now: Date = new Date()): Promise<number> {
    const abandoned = await this.prismaService.invoiceAttachment.findMany({
      where: {
        invoiceId: null,
        createdAt: { lt: subHours(now, DRAFT_ATTACHMENT_LIFETIME_HOURS) },
      },
    });

    let deleted = 0;
    for (const attachment of abandoned) {
      try {
        await this.remove(attachment);
        deleted++;
      } catch (error) {
        this.logger.error(
          `Could not delete abandoned draft; attachmentId=${attachment.id} error=${String(error)}`,
        );
      }
    }
    return deleted;
  }

  private async remove(attachment: InvoiceAttachment): Promise<void> {
    await this.fileStore.deleteFile(attachment.storagePath);
    // Only delete the row while it is still a draft, in case it was submitted a moment ago.
    await this.prismaService.invoiceAttachment.deleteMany({
      where: { id: attachment.id, invoiceId: null },
    });
  }

  private safeFileName(originalName: string): string {
    // Browsers send the name as latin1 bytes; read it back as utf8 so accents survive.
    const decoded = Buffer.from(originalName, 'latin1').toString('utf8');
    const name = Array.from(basename(decoded.replace(/\\/g, '/')))
      .filter((character) => character.charCodeAt(0) >= 32) // drop control characters
      .join('');
    return (name || 'attachment').slice(0, MAX_FILE_NAME_LENGTH);
  }
}
