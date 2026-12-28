import { Factory } from 'fishery';
import { faker } from '@faker-js/faker';
import { SharedInbox } from '@/generated/prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { sixCharHumanFriendlyCode } from '@/factories/code-generator';

const sharedInboxFactory = Factory.define<SharedInbox>(({ sequence }) => ({
  id: sequence,
  workspaceCode: sixCharHumanFriendlyCode(),
  emailAddress: `inbox${sequence}@${faker.internet.domainName()}`.toLowerCase(),
  name: faker.commerce.department(),
  createdByTeammateId: null,
  createdAt: faker.date.past(),
  updatedAt: faker.date.recent(),
}));

export async function persistSharedInbox(
  prismaService: PrismaService,
  sharedInbox: SharedInbox,
) {
  await prismaService.sharedInbox.create({ data: sharedInbox });
}

export default sharedInboxFactory;
