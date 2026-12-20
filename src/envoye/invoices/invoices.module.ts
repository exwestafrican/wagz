import { Module } from '@nestjs/common';
import { PermissionModule } from '@/permission/permission.module';
import { FeatureFlagModule } from '@/envoye/feature-flag/feature-flag.module';
import { StorageModule } from '@/storage/storage.module';
import { InvoicesController } from '@/envoye/invoices/invoices.controller';
import { InvoicesService } from '@/envoye/invoices/invoices.service';
import { InvoiceAttachmentsService } from '@/envoye/invoices/invoice-attachments.service';
import { InvoiceAccessPolicy } from '@/envoye/invoices/invoice-access.policy';
import { DraftAttachmentSweeper } from '@/envoye/invoices/draft-attachment-sweeper';

@Module({
  imports: [PermissionModule, FeatureFlagModule, StorageModule],
  controllers: [InvoicesController],
  providers: [
    InvoicesService,
    InvoiceAttachmentsService,
    InvoiceAccessPolicy,
    DraftAttachmentSweeper,
  ],
})
export class InvoicesModule {}
