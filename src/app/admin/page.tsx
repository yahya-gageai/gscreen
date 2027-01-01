import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { WithdrawalReviewForm } from "@/app/admin/withdrawal-review-form";
import { UserSuspensionForm } from "@/app/admin/user-suspension-form";
import { withdrawalsEnabled } from "@/lib/withdrawals/config";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  await requireAdmin();
  const canReviewWithdrawals = withdrawalsEnabled();
  const [userCount, pendingCoins, availableCoins, users, entries, withdrawals, auditLogs, outstandingDebt] = await Promise.all([
    prisma.user.count(),
    prisma.walletEntry.aggregate({ where: { status: "PENDING" }, _sum: { amountCoins: true } }),
    prisma.walletEntry.aggregate({ where: { status: "AVAILABLE" }, _sum: { amountCoins: true } }),
    prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, email: true, name: true, role: true, createdAt: true, suspendedAt: true },
    }),
    prisma.walletEntry.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { user: { select: { email: true } }, type: true, status: true, amountCoins: true, reference: true, createdAt: true },
    }),
    prisma.withdrawal.findMany({
      where: { status: "PENDING" },
      orderBy: { requestedAt: "asc" },
      include: { user: { select: { email: true } } },
    }),
    prisma.adminAuditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 30,
      include: { admin: { select: { email: true } } },
    }),
    prisma.walletDebt.aggregate({ where: { outstandingCoins: { gt: 0 } }, _sum: { outstandingCoins: true } }),
  ]);

  return (
    <main>
      <h1>Admin dashboard</h1>
      <div className="grid">
        <section className="card"><p className="muted">Members</p><h2>{userCount}</h2></section>
        <section className="card"><p className="muted">Pending coins</p><h2>{(pendingCoins._sum.amountCoins ?? 0).toLocaleString()}</h2></section>
        <section className="card"><p className="muted">Available coins</p><h2>{(availableCoins._sum.amountCoins ?? 0).toLocaleString()}</h2></section>
        <section className="card"><p className="muted">Outstanding reversal debt</p><h2>{(outstandingDebt._sum.outstandingCoins ?? 0).toLocaleString()}</h2></section>
      </div>
      <section className="card"><h2>Withdrawal requests</h2>{!canReviewWithdrawals && <p>Withdrawal actions are disabled by deployment configuration.</p>}{withdrawals.length === 0 ? <p className="muted">No pending withdrawal requests.</p> : (
        withdrawals.map((withdrawal) => <article key={withdrawal.id} className="card">
          <h3>{withdrawal.user.email} — {withdrawal.amountCoins.toLocaleString()} coins ({withdrawal.method})</h3>
          <p>Requested {withdrawal.requestedAt.toLocaleString()}. Payout details: <strong>{withdrawal.payoutDetails}</strong></p>
          <p>Risk flags: {withdrawal.riskFlags.length ? withdrawal.riskFlags.join(", ") : "none"}</p>
          {canReviewWithdrawals && <WithdrawalReviewForm withdrawalId={withdrawal.id} />}
        </article>)
      )}</section>
      <section className="card"><h2>Recent members</h2><table><thead><tr><th>Email</th><th>Name</th><th>Role</th><th>Status</th><th>Joined</th><th>Action</th></tr></thead><tbody>
        {users.map((user) => <tr key={user.id}><td>{user.email}</td><td>{user.name ?? "—"}</td><td>{user.role}</td><td>{user.suspendedAt ? "Suspended" : "Active"}</td><td>{user.createdAt.toLocaleDateString()}</td><td>{user.role === "USER" && <UserSuspensionForm userId={user.id} suspended={user.suspendedAt !== null} />}</td></tr>)}
      </tbody></table></section>
      <section className="card"><h2>Recent ledger entries</h2>{entries.length === 0 ? <p className="muted">No entries yet.</p> : (
        <table><thead><tr><th>Date</th><th>Member</th><th>Type</th><th>Status</th><th>Coins</th><th>Reference</th></tr></thead><tbody>
          {entries.map((entry) => <tr key={entry.reference}><td>{entry.createdAt.toLocaleDateString()}</td><td>{entry.user.email}</td><td>{entry.type}</td><td>{entry.status}</td><td>{entry.amountCoins.toLocaleString()}</td><td>{entry.reference}</td></tr>)}
        </tbody></table>
      )}</section>
      <section className="card"><h2>Admin action log</h2>{auditLogs.length === 0 ? <p className="muted">No admin actions yet.</p> : (
        <table><thead><tr><th>Date</th><th>Admin</th><th>Action</th><th>Target</th><th>Details</th></tr></thead><tbody>
          {auditLogs.map((log) => <tr key={log.id}><td>{log.createdAt.toLocaleString()}</td><td>{log.admin.email}</td><td>{log.action}</td><td>{log.targetId}</td><td><pre>{JSON.stringify(log.details)}</pre></td></tr>)}
        </tbody></table>
      )}</section>
    </main>
  );
}
