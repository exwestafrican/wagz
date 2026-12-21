import { IsOptional, Validate, validate } from 'class-validator';
import { IsValidIANATimezoneConstraint } from '@/common/validators/is-valid-iana-timezone';

class TimezoneDto {
  @IsOptional()
  @Validate(IsValidIANATimezoneConstraint)
  timezone?: string;
}

describe('IsValidIANATimezoneConstraint', () => {
  test.each(['Africa/Lagos', 'Europe/Dublin', 'UTC', 'America/New_York'])(
    'accepts IANA timezone %s',
    async (timezone: string) => {
      const timezoneDto = new TimezoneDto();
      timezoneDto.timezone = timezone;

      expect(await validate(timezoneDto)).toHaveLength(0);
    },
  );

  test.each(['Invalid/Timezone', '+01:00', ''])(
    'rejects timezone %s',
    async (timezone: string) => {
      const timezoneDto = new TimezoneDto();
      timezoneDto.timezone = timezone;

      const errors = await validate(timezoneDto);

      expect(errors.map((error) => error.property)).toContain('timezone');
    },
  );

  it('allows an omitted timezone', async () => {
    const timezoneDto = new TimezoneDto();

    expect(await validate(timezoneDto)).toHaveLength(0);
  });
});
