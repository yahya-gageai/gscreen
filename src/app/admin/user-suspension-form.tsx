"use client";

import { useState } from "react";

export function UserSuspensionForm({ userId, suspended }: { userId: string; suspended: boolean }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function updateStatus() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/admin/users/${userId}/suspension`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ suspended: !suspended }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not update account status.");
      window.location.reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update account status.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span>
      <button type="button" disabled={busy} onClick={() => void updateStatus()}>
        {suspended ? "Restore" : "Suspend"}
      </button>
      {message && <span role="status"> {message}</span>}
    </span>
  );
}