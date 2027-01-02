import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PermissionModule } from '@/permission/permission.module';
import { SharedInboxController } from '@/envoye/shared-inbox/shared-inbox.controller';
import { SharedInboxService } from '@/envoye/shared-inbox/shared-inbox.service';
import { SharedInboxConnectService } from '@/envoye/shared-inbox/shared-inbox-connect.service';

@Module({
  imports: [ConfigModule, PermissionModule],
  providers: [SharedInboxService, SharedInboxConnectService],
  controllers: [SharedInboxController],
})
export class SharedInboxModule {}
