import { createHash } from 'crypto';
import { Factory } from 'fishery';
import { faker } from '@faker-js/faker';
import { SharedInboxOAuthAttempt } from '@/generated/prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { sharedInboxOAuthAttemptExpiresAt } from '@/envoye/shared-inbox/shared-inbox-oauth-attempt';

const sharedInboxOAuthAttemptFactory = Factory.define<SharedInboxOAuthAttempt>(
  ({ sequence }) => {
    const createdAt = faker.date.recent();
    return {
      id: sequence,
      sharedInboxId: 1,
      startedById: 1,
      stateHash: createHash('sha256')
        .update(`shared-inbox-oauth-state-${sequence}`)
        .digest('hex'),
      encryptedCodeVerifier: `encrypted-code-verifier-${sequence}`,
      encryptionKeyVersion: 1,
      expiresAt: sharedInboxOAuthAttemptExpiresAt(createdAt),
      consumedAt: null,
      createdAt,
    };
  },
);

export async function persistSharedInboxOAuthAttempt(
  prismaService: PrismaService,
  sharedInboxOAuthAttempt: SharedInboxOAuthAttempt,
) {
  await prismaService.sharedInboxOAuthAttempt.create({
    data: sharedInboxOAuthAttempt,
  });
}

export default sharedInboxOAuthAttemptFactory;
