"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type Props = { mode: "signup" | "login" };

export function AuthForm({ mode }: Props) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setBusy(true);
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error ?? "Unable to complete sign in.");
        return;
      }
      router.push("/account");
      router.refresh();
    } catch {
      setMessage("Could not reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      {mode === "signup" && (
        <label>Name <input name="name" autoComplete="name" maxLength={80} /></label>
      )}
      <label>Email <input name="email" type="email" autoComplete="email" required /></label>
      {mode === "signup" && (
        <label>Referral code (optional) <input name="referralCode" autoComplete="off" /></label>
      )}
      {mode === "signup" && (
        <label className="checkbox-label">
          <input name="termsAccepted" type="checkbox" value="true" required />
          <span>I am 18 or older and accept the <Link href="/terms">Terms</Link></span>
        </label>
      )}
      <label>
        Password
        <input
          name="password"
          type="password"
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
          minLength={mode === "signup" ? 12 : undefined}
          required
        />
      </label>
      {mode === "signup" && <p className="muted">Use at least 12 characters.</p>}
      <button disabled={busy}>{busy ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"}</button>
      {message && <p role="alert">{message}</p>}
    </form>
  );
}
