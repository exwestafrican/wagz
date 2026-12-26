import { CreateExpressInterestDto } from '@/barn/express-interest/dto/create-express-interest.dto';

export type ZohoFormsRecord = {
  id: string;
};

export class ZohoFormsUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ZohoFormsUnavailableError';
  }
}

export abstract class ZohoFormsClient {
  abstract addExpressInterestRecord(
    answers: CreateExpressInterestDto,
  ): Promise<ZohoFormsRecord>;
}
