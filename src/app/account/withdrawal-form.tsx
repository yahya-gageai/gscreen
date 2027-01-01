"use client";

import { useState } from "react";

export function WithdrawalForm({ availableCoins, hasDebt }: { availableCoins: number; hasDebt: boolean }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const form = event.currentTarget;
    const formData = new FormData(form);
    try {
      const response = await fetch("/api/withdrawals", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          amountCoins: Number(formData.get("amountCoins")),
          method: formData.get("method"),
          payoutDetails: formData.get("payoutDetails"),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not submit withdrawal.");
      setMessage("Request submitted. The coins are held while an admin reviews it.");
      form.reset();
      window.location.reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not submit withdrawal.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <h2>Withdraw</h2>
      <p className="muted">Minimum $3 (3,000 coins). Manual review is required. Coins are held while pending.</p>
      {hasDebt ? <p role="status">Withdrawals are unavailable until outstanding reward debt is repaid.</p> : (
        <form onSubmit={submit}>
          <label>Amount in coins<input name="amountCoins" type="number" min="3000" step="1" max={availableCoins} required /></label>
          <label>Payment method<select name="method" defaultValue="JAZZCASH"><option value="JAZZCASH">JazzCash</option><option value="EASYPAISA">Easypaisa</option><option value="BANK">Bank</option></select></label>
          <label>Account / payment details<input name="payoutDetails" autoComplete="off" minLength={4} maxLength={200} required /></label>
          <button disabled={busy || availableCoins < 3000}>{busy ? "Submitting…" : "Request withdrawal"}</button>
        </form>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
