import sharedInboxOAuthAttemptFactory from '@/factories/shared-inbox-oauth-attempt.factory';
import {
  canTeammateFinishSharedInboxOAuthAttempt,
  isSharedInboxOAuthAttemptUsable,
  sharedInboxOAuthAttemptExpiresAt,
} from '@/envoye/shared-inbox/shared-inbox-oauth-attempt';

describe('shared inbox OAuth attempt', () => {
  const startedAt = new Date('2027-01-02T16:00:00.000Z');
  const koboMartAdminId = 11;
  const otherAdminId = 12;

  it('expires 10 minutes after the admin starts connecting Gmail', () => {
    expect(sharedInboxOAuthAttemptExpiresAt(startedAt)).toEqual(
      new Date('2027-01-02T16:10:00.000Z'),
    );
  });

  it('can still be finished before it expires', () => {
    const connectAttempt = sharedInboxOAuthAttemptFactory.build({
      startedById: koboMartAdminId,
      createdAt: startedAt,
      expiresAt: sharedInboxOAuthAttemptExpiresAt(startedAt),
      consumedAt: null,
    });

    expect(
      isSharedInboxOAuthAttemptUsable(
        connectAttempt,
        new Date('2027-01-02T16:09:59.000Z'),
      ),
    ).toBe(true);
    expect(
      canTeammateFinishSharedInboxOAuthAttempt(
        connectAttempt,
        koboMartAdminId,
        new Date('2027-01-02T16:09:59.000Z'),
      ),
    ).toBe(true);
  });

  it('cannot be used after it expires', () => {
    const connectAttempt = sharedInboxOAuthAttemptFactory.build({
      startedById: koboMartAdminId,
      createdAt: startedAt,
      expiresAt: sharedInboxOAuthAttemptExpiresAt(startedAt),
      consumedAt: null,
    });
    const expiredAt = new Date('2027-01-02T16:10:00.000Z');

    expect(isSharedInboxOAuthAttemptUsable(connectAttempt, expiredAt)).toBe(
      false,
    );
    expect(
      canTeammateFinishSharedInboxOAuthAttempt(
        connectAttempt,
        koboMartAdminId,
        expiredAt,
      ),
    ).toBe(false);
  });

  it('cannot be used after it is finished', () => {
    const finishedAttempt = sharedInboxOAuthAttemptFactory.build({
      startedById: koboMartAdminId,
      createdAt: startedAt,
      expiresAt: sharedInboxOAuthAttemptExpiresAt(startedAt),
      consumedAt: new Date('2027-01-02T16:02:00.000Z'),
    });
    const stillWithinLifetime = new Date('2027-01-02T16:03:00.000Z');

    expect(
      isSharedInboxOAuthAttemptUsable(finishedAttempt, stillWithinLifetime),
    ).toBe(false);
    expect(
      canTeammateFinishSharedInboxOAuthAttempt(
        finishedAttempt,
        koboMartAdminId,
        stillWithinLifetime,
      ),
    ).toBe(false);
  });

  it('can only be finished by the admin who started it', () => {
    const connectAttempt = sharedInboxOAuthAttemptFactory.build({
      startedById: koboMartAdminId,
      createdAt: startedAt,
      expiresAt: sharedInboxOAuthAttemptExpiresAt(startedAt),
      consumedAt: null,
    });
    const stillWithinLifetime = new Date('2027-01-02T16:03:00.000Z');

    expect(
      canTeammateFinishSharedInboxOAuthAttempt(
        connectAttempt,
        otherAdminId,
        stillWithinLifetime,
      ),
    ).toBe(false);
  });
});
