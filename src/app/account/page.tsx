import Link from "next/link";
import { LogoutButton } from "@/app/logout-button";
import { WithdrawalForm } from "@/app/account/withdrawal-form";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { withdrawalsEnabled } from "@/lib/withdrawals/config";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const user = await requireUser();
  const [pending, available, entries, withdrawals, debt] = await Promise.all([
    prisma.walletEntry.aggregate({ where: { userId: user.id, status: "PENDING" }, _sum: { amountCoins: true } }),
    prisma.walletEntry.aggregate({ where: { userId: user.id, status: "AVAILABLE" }, _sum: { amountCoins: true } }),
    prisma.walletEntry.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 25,
      select: { id: true, type: true, status: true, amountCoins: true, description: true, createdAt: true },
    }),
    prisma.withdrawal.findMany({
      where: { userId: user.id },
      orderBy: { requestedAt: "desc" },
      take: 20,
      select: { id: true, amountCoins: true, method: true, status: true, requestedAt: true, paymentReference: true, reviewNote: true },
    }),
    prisma.walletDebt.aggregate({ where: { userId: user.id, outstandingCoins: { gt: 0 } }, _sum: { outstandingCoins: true } }),
  ]);
  const pendingCoins = pending._sum.amountCoins ?? 0;
  const availableCoins = available._sum.amountCoins ?? 0;
  const outstandingDebt = debt._sum.outstandingCoins ?? 0;

  return (
    <main>
      <h1>Welcome{user.name ? `, ${user.name}` : ""}</h1>
      {user.suspendedAt && <p className="notice">Your account is suspended. You cannot earn or withdraw while it is suspended.</p>}
      <div className="grid">
        <section className="card"><p className="muted">Available</p><h2>{availableCoins.toLocaleString()} coins</h2><p>${(availableCoins / 1000).toFixed(2)} equivalent</p></section>
        <section className="card"><p className="muted">Pending</p><h2>{pendingCoins.toLocaleString()} coins</h2><p>Pending coins are held 30–45 days for verification.</p></section>
      </div>
      <section className="card">
        <h2>Wallet ledger</h2>
        {entries.length === 0 ? <p className="muted">No wallet activity yet. Reward offers are not connected.</p> : (
          <table><thead><tr><th>Date</th><th>Description</th><th>Status</th><th>Coins</th></tr></thead>
            <tbody>{entries.map((entry) => <tr key={entry.id}>
              <td>{entry.createdAt.toLocaleDateString()}</td><td>{entry.description}</td>
              <td>{entry.status.toLowerCase()}</td><td>{entry.amountCoins.toLocaleString()}</td>
            </tr>)}</tbody>
          </table>
        )}
      </section>
      {outstandingDebt > 0 && <p className="notice">Outstanding reversal debt: {outstandingDebt.toLocaleString()} coins. Future released rewards pay this down before becoming available.</p>}
      {user.suspendedAt
        ? <section className="card"><h2>Withdraw</h2><p>Withdrawals are unavailable while your account is suspended.</p></section>
        : withdrawalsEnabled()
        ? <WithdrawalForm availableCoins={availableCoins} hasDebt={outstandingDebt > 0} />
        : <section className="card"><h2>Withdraw</h2><p>Withdrawals are currently disabled.</p></section>}
      <section className="card">
        <h2>Withdrawal history</h2>
        {withdrawals.length === 0 ? <p className="muted">No withdrawal requests yet.</p> : (
          <table><thead><tr><th>Date</th><th>Method</th><th>Coins</th><th>Status</th><th>Payment reference / note</th></tr></thead>
            <tbody>{withdrawals.map((withdrawal) => <tr key={withdrawal.id}>
              <td>{withdrawal.requestedAt.toLocaleDateString()}</td><td>{withdrawal.method}</td>
              <td>{withdrawal.amountCoins.toLocaleString()}</td><td>{withdrawal.status.toLowerCase()}</td>
              <td>{withdrawal.paymentReference ?? withdrawal.reviewNote ?? "—"}</td>
            </tr>)}</tbody>
          </table>
        )}
      </section>
      <section className="card"><h2>Referrals</h2><p>Your referral code: <strong>{user.referralCode}</strong></p><p className="muted">Referral rewards are only credited on eligible, verified revenue.</p></section>
      {user.role === "ADMIN" && <p><Link href="/admin">Open admin dashboard</Link></p>}
      <LogoutButton />
    </main>
  );
}
