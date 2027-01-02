import { PrismaService } from '@/prisma/prisma.service';

export async function resetDb(prismaService: PrismaService) {
  await prismaService.sharedInboxCredential.deleteMany();
  await prismaService.sharedInboxOAuthAttempt.deleteMany();
  await prismaService.sharedInbox.deleteMany();
  await prismaService.preVerification.deleteMany();
  await prismaService.featureFlag.deleteMany();
  await prismaService.workspace.deleteMany();
  await prismaService.companyProfile.deleteMany();
  await prismaService.device.deleteMany();
  await prismaService.paymentCollection.deleteMany();
  await prismaService.reservedAccount.deleteMany();
  await prismaService.booking.deleteMany();
  await prismaService.rideRequest.deleteMany();
  await prismaService.queuedJob.deleteMany();
  await prismaService.pausedTask.deleteMany();
  await prismaService.reservedAccountRequestLog.deleteMany();
  await prismaService.user.deleteMany();
}
