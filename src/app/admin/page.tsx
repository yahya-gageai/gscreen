import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  await requireAdmin();
  const [userCount, pendingCoins, availableCoins, users, entries] = await Promise.all([
    prisma.user.count(),
    prisma.walletEntry.aggregate({ where: { status: "PENDING" }, _sum: { amountCoins: true } }),
    prisma.walletEntry.aggregate({ where: { status: "AVAILABLE" }, _sum: { amountCoins: true } }),
    prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { email: true, name: true, role: true, createdAt: true },
    }),
    prisma.walletEntry.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { user: { select: { email: true } }, type: true, status: true, amountCoins: true, reference: true, createdAt: true },
    }),
  ]);

  return (
    <main>
      <h1>Admin dashboard</h1>
      <div className="grid">
        <section className="card"><p className="muted">Members</p><h2>{userCount}</h2></section>
        <section className="card"><p className="muted">Pending coins</p><h2>{(pendingCoins._sum.amountCoins ?? 0).toLocaleString()}</h2></section>
        <section className="card"><p className="muted">Available coins</p><h2>{(availableCoins._sum.amountCoins ?? 0).toLocaleString()}</h2></section>
      </div>
      <section className="card"><h2>Recent members</h2><table><thead><tr><th>Email</th><th>Name</th><th>Role</th><th>Joined</th></tr></thead><tbody>
        {users.map((user) => <tr key={user.email}><td>{user.email}</td><td>{user.name ?? "—"}</td><td>{user.role}</td><td>{user.createdAt.toLocaleDateString()}</td></tr>)}
      </tbody></table></section>
      <section className="card"><h2>Recent ledger entries</h2>{entries.length === 0 ? <p className="muted">No entries yet.</p> : (
        <table><thead><tr><th>Date</th><th>Member</th><th>Type</th><th>Status</th><th>Coins</th><th>Reference</th></tr></thead><tbody>
          {entries.map((entry) => <tr key={entry.reference}><td>{entry.createdAt.toLocaleDateString()}</td><td>{entry.user.email}</td><td>{entry.type}</td><td>{entry.status}</td><td>{entry.amountCoins.toLocaleString()}</td><td>{entry.reference}</td></tr>)}
        </tbody></table>
      )}</section>
    </main>
  );
}
