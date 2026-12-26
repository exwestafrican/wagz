import { Module } from '@nestjs/common';
import { ExpressInterestController } from '@/barn/express-interest/express-interest.controller';
import { ExpressInterestService } from '@/barn/express-interest/express-interest.service';
import { UnavailableZohoFormsClient } from '@/barn/express-interest/unavailable-zoho-forms.client';
import { ZohoFormsClient } from '@/barn/express-interest/zoho-forms.client';

@Module({
  imports: [],
  controllers: [ExpressInterestController],
  providers: [
    ExpressInterestService,
    {
      provide: ZohoFormsClient,
      useClass: UnavailableZohoFormsClient,
    },
  ],
})
export class BarnExpressInterestModule {}
