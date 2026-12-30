import { Module } from '@nestjs/common';
import { PermissionModule } from '@/permission/permission.module';
import { SharedInboxController } from '@/envoye/shared-inbox/shared-inbox.controller';
import { SharedInboxService } from '@/envoye/shared-inbox/shared-inbox.service';

@Module({
  imports: [PermissionModule],
  providers: [SharedInboxService],
  controllers: [SharedInboxController],
})
export class SharedInboxModule {}
