import { Factory } from 'fishery';
import { faker } from '@faker-js/faker';
import { SharedInbox } from '@/generated/prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { sixCharHumanFriendlyCode } from '@/factories/code-generator';

const sharedInboxFactory = Factory.define<SharedInbox>(({ sequence }) => ({
  id: sequence,
  workspaceCode: sixCharHumanFriendlyCode(),
  email: `inbox${sequence}@${faker.internet.domainName()}`.toLowerCase(),
  name: faker.commerce.department(),
  createdById: 1,
  createdAt: faker.date.past(),
  updatedAt: faker.date.recent(),
}));

export async function persistSharedInbox(
  prismaService: PrismaService,
  sharedInbox: SharedInbox,
) {
  // Let the database assign the id so it cannot collide with inboxes the service creates.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id: _, ...sharedInboxWithoutId } = sharedInbox;
  await prismaService.sharedInbox.create({ data: sharedInboxWithoutId });
}

export default sharedInboxFactory;
