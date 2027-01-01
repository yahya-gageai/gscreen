import { AdminAuditAction, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export class UserSuspensionNotFoundError extends Error {}
export class UserSuspensionConflictError extends Error {}
export class UserSuspensionRuleError extends Error {}

export async function setUserSuspended(
  adminId: string,
  userId: string,
  suspended: boolean,
  now = new Date(),
) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, suspendedAt: true },
    });
    if (!user) throw new UserSuspensionNotFoundError("User not found.");
    if (user.role === UserRole.ADMIN) {
      throw new UserSuspensionRuleError("Administrator accounts cannot be suspended.");
    }
    if ((user.suspendedAt !== null) === suspended) {
      throw new UserSuspensionConflictError(suspended ? "User is already suspended." : "User is not suspended.");
    }

    const updated = await tx.user.update({
      where: { id: userId },
      data: { suspendedAt: suspended ? now : null },
      select: { id: true, suspendedAt: true },
    });
    await tx.adminAuditLog.create({
      data: {
        adminId,
        targetId: userId,
        action: suspended ? AdminAuditAction.USER_SUSPENDED : AdminAuditAction.USER_RESTORED,
        details: { suspendedAt: suspended ? now.toISOString() : null },
        createdAt: now,
      },
    });
    return updated;
  });
}