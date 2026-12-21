import {
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { isRideDateTime } from '@/fahari/booking/ride-date-time';

@ValidatorConstraint({ async: false })
export class IsRideDateTimeConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return isRideDateTime(value);
  }

  defaultMessage(): string {
    return 'must be an ISO date-time, with or without a UTC offset';
  }
}
