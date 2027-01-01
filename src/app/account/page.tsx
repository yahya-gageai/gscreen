import Link from "next/link";
import { LogoutButton } from "@/app/logout-button";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const user = await requireUser();
  const [pending, available, entries] = await Promise.all([
    prisma.walletEntry.aggregate({ where: { userId: user.id, status: "PENDING" }, _sum: { amountCoins: true } }),
    prisma.walletEntry.aggregate({ where: { userId: user.id, status: "AVAILABLE" }, _sum: { amountCoins: true } }),
    prisma.walletEntry.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 25,
      select: { id: true, type: true, status: true, amountCoins: true, description: true, createdAt: true },
    }),
  ]);
  const pendingCoins = pending._sum.amountCoins ?? 0;
  const availableCoins = available._sum.amountCoins ?? 0;

  return (
    <main>
      <h1>Welcome{user.name ? `, ${user.name}` : ""}</h1>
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
      <section className="card"><h2>Referrals</h2><p>Your referral code: <strong>{user.referralCode}</strong></p><p className="muted">Referral rewards are only credited on eligible, verified revenue.</p></section>
      {user.role === "ADMIN" && <p><Link href="/admin">Open admin dashboard</Link></p>}
      <LogoutButton />
    </main>
  );
}
