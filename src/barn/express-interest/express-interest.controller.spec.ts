import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from '@/test-helpers/test-app';
import getHttpServer from '@/test-helpers/get-http-server';
import { ExpressInterestController } from '@/barn/express-interest/express-interest.controller';
import { ExpressInterestService } from '@/barn/express-interest/express-interest.service';
import { CreateExpressInterestDto } from '@/barn/express-interest/dto/create-express-interest.dto';
import {
  ExpressInterestResidenceCode,
  IncomeSource,
  MonthlyIncomeBand,
  MoveInTiming,
  StayLength,
} from '@/barn/express-interest/express-interest.enums';
import { UnavailableZohoFormsClient } from '@/barn/express-interest/unavailable-zoho-forms.client';
import {
  ZohoFormsClient,
  ZohoFormsRecord,
} from '@/barn/express-interest/zoho-forms.client';

function irokoExpressInterest(
  overrides: Partial<CreateExpressInterestDto> = {},
): CreateExpressInterestDto {
  return {
    code: ExpressInterestResidenceCode.IROKO,
    fullName: 'Amara Okafor',
    email: 'amara@example.com',
    phone: {
      countryCallingCode: '+234',
      nationalNumber: '8012345678',
      countryIsoCode: 'ng',
    },
    occupation: 'Product designer',
    incomeSource: IncomeSource.SALARIED_EMPLOYMENT,
    monthlyIncomeBand: MonthlyIncomeBand.FROM_400000_TO_600000,
    moveInTiming: MoveInTiming.WITHIN_A_MONTH,
    stayLength: StayLength.FROM_6_TO_12_MONTHS,
    livedWithOthersBefore: true,
    selfDescription: 'I work in Yaba and want a quieter house.',
    whyTheBarn: 'I want a well-kept shared home in Ogba.',
    ...overrides,
  };
}

class RecordingZohoFormsClient extends ZohoFormsClient {
  addExpressInterestRecord(): Promise<ZohoFormsRecord> {
    return Promise.resolve({ id: 'zoho-record-iroko-amara' });
  }
}

describe('ExpressInterestController', () => {
  let app: INestApplication;

  async function startApp(zohoFormsClient: ZohoFormsClient) {
    const module = await Test.createTestingModule({
      imports: [ConfigModule.forRoot()],
      controllers: [ExpressInterestController],
      providers: [
        {
          provide: ExpressInterestService,
          useFactory: () => new ExpressInterestService(zohoFormsClient),
        },
      ],
    }).compile();

    app = await createTestApp(module);
  }

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  it('returns 201 with the Zoho record id when Forms accepts the answers', async () => {
    await startApp(new RecordingZohoFormsClient());

    const response = await request(getHttpServer(app))
      .post('/barn/express-interest')
      .send(irokoExpressInterest())
      .expect(201);

    expect(response.body).toEqual({ id: 'zoho-record-iroko-amara' });
  });

  it('returns 503 for a valid body while Zoho Forms is unavailable', async () => {
    await startApp(new UnavailableZohoFormsClient());

    const response = await request(getHttpServer(app))
      .post('/barn/express-interest')
      .send(irokoExpressInterest())
      .expect(503);

    expect(response.body).not.toHaveProperty('id');
  });

  it('returns 400 when the body is missing required answers', async () => {
    await startApp(new UnavailableZohoFormsClient());

    await request(getHttpServer(app))
      .post('/barn/express-interest')
      .send({})
      .expect(400);
  });

  it('returns 400 for an unknown residence code', async () => {
    await startApp(new UnavailableZohoFormsClient());

    await request(getHttpServer(app))
      .post('/barn/express-interest')
      .send(
        irokoExpressInterest({
          code: 'the-oaks' as ExpressInterestResidenceCode,
        }),
      )
      .expect(400);
  });

  it('returns 400 for a disposable email', async () => {
    await startApp(new UnavailableZohoFormsClient());

    await request(getHttpServer(app))
      .post('/barn/express-interest')
      .send(irokoExpressInterest({ email: 'amara@10minutemail.com' }))
      .expect(400);
  });

  it('returns 400 for an unknown income source', async () => {
    await startApp(new UnavailableZohoFormsClient());

    await request(getHttpServer(app))
      .post('/barn/express-interest')
      .send(
        irokoExpressInterest({
          incomeSource: 'crypto-trading' as IncomeSource,
        }),
      )
      .expect(400);
  });

  it('returns 400 when the body includes an unknown field', async () => {
    await startApp(new UnavailableZohoFormsClient());

    await request(getHttpServer(app))
      .post('/barn/express-interest')
      .send({ ...irokoExpressInterest(), nickname: 'Amara' })
      .expect(400);
  });
});
