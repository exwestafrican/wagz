import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDefined,
  IsEnum,
  IsISO31661Alpha2,
  IsNotEmpty,
  IsString,
  MaxLength,
  Validate,
  ValidateNested,
} from 'class-validator';
import { PhoneNumberDto } from '@/common/dto/phone-number.dto';
import { IsValidEmail } from '@/common/validators/is-valid-email';
import { IsValidPhoneNumberConstraint } from '@/common/validators/is-valid-phone-number';
import {
  ExpressInterestResidenceCode,
  IncomeSource,
  MonthlyIncomeBand,
  MoveInTiming,
  StayLength,
} from '@/barn/express-interest/express-interest.enums';

export class ExpressInterestPhoneDto extends PhoneNumberDto {
  @ApiProperty({
    description: 'ISO 3166-1 alpha-2 country for the phone number',
    example: 'ng',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @IsNotEmpty()
  @IsISO31661Alpha2()
  countryIsoCode: string;
}

export class CreateExpressInterestDto {
  @ApiProperty({
    description: 'Residence the person is asking about',
    enum: ExpressInterestResidenceCode,
    example: ExpressInterestResidenceCode.IROKO,
  })
  @IsEnum(ExpressInterestResidenceCode)
  code: ExpressInterestResidenceCode;

  @ApiProperty({ description: 'Full name', example: 'Amara Okafor' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  fullName: string;

  @ApiProperty({
    description: 'Email address',
    example: 'amara@example.com',
  })
  @IsValidEmail()
  @MaxLength(255)
  email: string;

  @ApiProperty({ type: ExpressInterestPhoneDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => ExpressInterestPhoneDto)
  @Validate(IsValidPhoneNumberConstraint)
  phone: ExpressInterestPhoneDto;

  @ApiProperty({
    description: 'Occupation or profession',
    example: 'Product designer',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  occupation: string;

  @ApiProperty({
    enum: IncomeSource,
    example: IncomeSource.SALARIED_EMPLOYMENT,
  })
  @IsEnum(IncomeSource)
  incomeSource: IncomeSource;

  @ApiProperty({
    enum: MonthlyIncomeBand,
    example: MonthlyIncomeBand.FROM_400000_TO_600000,
  })
  @IsEnum(MonthlyIncomeBand)
  monthlyIncomeBand: MonthlyIncomeBand;

  @ApiProperty({ enum: MoveInTiming, example: MoveInTiming.WITHIN_A_MONTH })
  @IsEnum(MoveInTiming)
  moveInTiming: MoveInTiming;

  @ApiProperty({ enum: StayLength, example: StayLength.FROM_6_TO_12_MONTHS })
  @IsEnum(StayLength)
  stayLength: StayLength;

  @ApiProperty({
    description: 'Whether the person has lived with other people before',
    example: true,
  })
  @IsBoolean()
  livedWithOthersBefore: boolean;

  @ApiProperty({
    description: 'How the person would describe themselves and their lifestyle',
    example: 'I work in Yaba and want a quieter house.',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  selfDescription: string;

  @ApiProperty({
    description: 'Why the person would like to be part of The Barn',
    example: 'I want a well-kept shared home in Ogba.',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  whyTheBarn: string;
}
