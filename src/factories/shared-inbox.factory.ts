import { Factory } from 'fishery';
import { faker } from '@faker-js/faker';
import {
  SharedInbox,
  SharedInboxConnectionStatus,
} from '@/generated/prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { sixCharHumanFriendlyCode } from '@/factories/code-generator';

const sharedInboxFactory = Factory.define<SharedInbox>(({ sequence }) => ({
  id: sequence,
  workspaceCode: sixCharHumanFriendlyCode(),
  email: `inbox${sequence}@${faker.internet.domainName()}`.toLowerCase(),
  name: faker.commerce.department(),
  createdById: 1,
  connectionStatus: SharedInboxConnectionStatus.PENDING_CONNECTION,
  connectedAt: null,
  connectedById: null,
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
