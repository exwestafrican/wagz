import { Factory } from 'fishery';
import { faker } from '@faker-js/faker';
import { SharedInboxCredential } from '@/generated/prisma/client';
import { PrismaService } from '@/prisma/prisma.service';

const sharedInboxCredentialFactory = Factory.define<SharedInboxCredential>(
  ({ sequence }) => {
    const createdAt = faker.date.past();
    return {
      id: sequence,
      sharedInboxId: 1,
      encryptedRefreshToken: `encrypted-refresh-token-${sequence}`,
      encryptionKeyVersion: 1,
      grantedScopes: 'https://www.googleapis.com/auth/gmail.readonly',
      connectedById: 1,
      createdAt,
      updatedAt: createdAt,
    };
  },
);

export async function persistSharedInboxCredential(
  prismaService: PrismaService,
  sharedInboxCredential: SharedInboxCredential,
) {
  await prismaService.sharedInboxCredential.create({
    data: sharedInboxCredential,
  });
}

export default sharedInboxCredentialFactory;
