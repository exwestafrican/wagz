import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ENVIROMENT } from '@/common/const';
import { Time } from '@/common/utils';
import { InvoiceAttachmentsService } from '@/envoye/invoices/invoice-attachments.service';

// Every hour, deletes invoice files that were uploaded but never submitted.
@Injectable()
export class DraftAttachmentSweeper implements OnModuleInit, OnModuleDestroy {
  logger = new Logger(DraftAttachmentSweeper.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly attachmentsService: InvoiceAttachmentsService,
    private readonly configService: ConfigService,
  ) {}

  onModuleInit() {
    if (this.configService.get<string>('NODE_ENV') === ENVIROMENT.TEST) return;
    this.timer = setInterval(
      () => void this.sweep(),
      Time.durationInMilliseconds.hours(1),
    );
    this.timer.unref(); // never keeps the process alive on its own
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async sweep(): Promise<void> {
    try {
      const deleted = await this.attachmentsService.deleteAbandonedDrafts();
      if (deleted > 0)
        this.logger.log(`Deleted abandoned invoice drafts; count=${deleted}`);
    } catch (error) {
      this.logger.error(`Draft sweep failed; error=${String(error)}`);
    }
  }
}
