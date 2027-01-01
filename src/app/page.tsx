import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";

export default async function HomePage() {
  const user = await getCurrentUser();
  return (
    <main>
      <section className="card">
        <p className="muted">A straightforward rewards platform</p>
        <h1>Earn coins for eligible activities.</h1>
        <p>
          1,000 coins equal $1. Rewards remain pending for 30–45 days while activity
          is verified. There is no joining fee, and rewards are not guaranteed income.
        </p>
        <p className="notice">
          Reward partners are not connected yet. No offers or earnings are currently available.
        </p>
        <p>
          {user ? <Link href="/account">Go to your account</Link> : (
            <><Link href="/signup">Create an account</Link> or <Link href="/login">sign in</Link></>
          )}
        </p>
      </section>
    </main>
  );
}
