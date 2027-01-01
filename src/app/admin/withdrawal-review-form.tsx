"use client";

import { useState } from "react";

export function WithdrawalReviewForm({ withdrawalId }: { withdrawalId: string }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function review(decision: "approve" | "reject", form: HTMLFormElement) {
    setBusy(true);
    setMessage("");
    const formData = new FormData(form);
    const body = decision === "approve"
      ? { decision, paymentReference: formData.get("paymentReference"), note: formData.get("note") }
      : { decision, reason: formData.get("reason") };
    try {
      const response = await fetch(`/api/admin/withdrawals/${withdrawalId}/review`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not review withdrawal.");
      setMessage(decision === "approve" ? "Marked paid." : "Rejected and returned the held coins.");
      window.location.reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not review withdrawal.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => event.preventDefault()}>
      <label>Payment reference<input name="paymentReference" maxLength={150} /></label>
      <label>Approval note<input name="note" maxLength={500} /></label>
      <button disabled={busy} onClick={(event) => { if (event.currentTarget.form) void review("approve", event.currentTarget.form); }}>Mark paid</button>
      <label>Rejection reason<input name="reason" minLength={3} maxLength={500} /></label>
      <button disabled={busy} onClick={(event) => { if (event.currentTarget.form) void review("reject", event.currentTarget.form); }}>Reject and refund</button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
