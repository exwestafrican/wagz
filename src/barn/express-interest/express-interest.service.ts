import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { CreateExpressInterestDto } from '@/barn/express-interest/dto/create-express-interest.dto';
import {
  ZohoFormsClient,
  ZohoFormsUnavailableError,
} from '@/barn/express-interest/zoho-forms.client';

@Injectable()
export class ExpressInterestService {
  constructor(private readonly zohoFormsClient: ZohoFormsClient) {}

  async submit(answers: CreateExpressInterestDto): Promise<{ id: string }> {
    try {
      const createdRecord =
        await this.zohoFormsClient.addExpressInterestRecord(answers);
      return { id: createdRecord.id };
    } catch (error) {
      if (error instanceof ZohoFormsUnavailableError) {
        throw new ServiceUnavailableException();
      }
      throw error;
    }
  }
}
