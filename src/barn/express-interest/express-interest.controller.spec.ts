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
  IncomeSource,
  LivedWithOthersBefore,
  MonthlyIncomeBand,
  MoveInTiming,
  StayLength,
} from '@/barn/express-interest/express-interest.enums';
import { UnavailableZohoFormsClient } from '@/barn/express-interest/unavailable-zoho-forms.client';
import {
  ZohoFormsClient,
  ZohoFormsRecord,
} from '@/barn/express-interest/zoho-forms.client';

function barnExpressInterest(
  overrides: Partial<CreateExpressInterestDto> = {},
): CreateExpressInterestDto {
  return {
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
    livedWithOthersBefore: LivedWithOthersBefore.YES,
    hasCar: false,
    ...overrides,
  };
}

class RecordingZohoFormsClient extends ZohoFormsClient {
  addExpressInterestRecord(): Promise<ZohoFormsRecord> {
    return Promise.resolve({ id: 'zoho-record-amara' });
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
      .send(barnExpressInterest())
      .expect(201);

    expect(response.body).toEqual({ id: 'zoho-record-amara' });
  });

  it('returns 503 for a valid body while Zoho Forms is unavailable', async () => {
    await startApp(new UnavailableZohoFormsClient());

    const response = await request(getHttpServer(app))
      .post('/barn/express-interest')
      .send(barnExpressInterest())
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

  it('returns 400 for a disposable email', async () => {
    await startApp(new UnavailableZohoFormsClient());

    await request(getHttpServer(app))
      .post('/barn/express-interest')
      .send(barnExpressInterest({ email: 'amara@10minutemail.com' }))
      .expect(400);
  });

  it('returns 400 for an unknown income source', async () => {
    await startApp(new UnavailableZohoFormsClient());

    await request(getHttpServer(app))
      .post('/barn/express-interest')
      .send(
        barnExpressInterest({
          incomeSource: 'crypto-trading' as IncomeSource,
        }),
      )
      .expect(400);
  });

  it('returns 400 when lived-with-others is a boolean', async () => {
    await startApp(new UnavailableZohoFormsClient());

    await request(getHttpServer(app))
      .post('/barn/express-interest')
      .send({ ...barnExpressInterest(), livedWithOthersBefore: true })
      .expect(400);
  });

  it('returns 400 when hasCar is missing', async () => {
    await startApp(new UnavailableZohoFormsClient());

    const answersWithoutCar: Partial<CreateExpressInterestDto> =
      barnExpressInterest();
    delete answersWithoutCar.hasCar;

    await request(getHttpServer(app))
      .post('/barn/express-interest')
      .send(answersWithoutCar)
      .expect(400);
  });

  it('returns 400 when the body includes a dropped field', async () => {
    await startApp(new UnavailableZohoFormsClient());

    await request(getHttpServer(app))
      .post('/barn/express-interest')
      .send({ ...barnExpressInterest(), code: 'iroko' })
      .expect(400);
  });
});
