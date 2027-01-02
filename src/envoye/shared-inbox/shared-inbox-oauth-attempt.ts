import { SharedInboxOAuthAttempt } from '@/generated/prisma/client';
import { Time } from '@/common/utils';

export const SHARED_INBOX_OAUTH_ATTEMPT_LIFETIME_MS =
  Time.durationInMilliseconds.minutes(10);

export function expiresAt(startedAt: Date): Date {
  return new Date(startedAt.getTime() + SHARED_INBOX_OAUTH_ATTEMPT_LIFETIME_MS);
}

export function isConsumed(attempt: SharedInboxOAuthAttempt): boolean {
  return Boolean(attempt.consumedAt);
}

export function isExpired(
  attempt: SharedInboxOAuthAttempt,
  now: Date,
): boolean {
  return now.getTime() >= attempt.expiresAt.getTime();
}

export function isUsable(attempt: SharedInboxOAuthAttempt, now: Date): boolean {
  return !isConsumed(attempt) && !isExpired(attempt, now);
}

export function canTeammateFinish(
  attempt: SharedInboxOAuthAttempt,
  teammateId: number,
  now: Date,
): boolean {
  return attempt.startedById === teammateId && isUsable(attempt, now);
}
