import type { PrismaClient } from "@wl/db";

/**
 * Permanently deletes a user and everything tied to them: tracked tickets (including any
 * encrypted PNR still stored), their check history and outcomes, alerts, sessions and link codes.
 *
 * predictions_log rows stay. They hold only anonymous prediction inputs (train, date, class, quota,
 * WL position) and lose their link to the ticket, so they can't be tied back to the person.
 */
export async function deleteAccount(prisma: PrismaClient, userId: string): Promise<void> {
  // deleteMany: deleting an already-deleted account is a no-op rather than an error.
  await prisma.user.deleteMany({ where: { id: userId } });
}
