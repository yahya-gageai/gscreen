"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function LogoutButton() {
  const router = useRouter();
  const [message, setMessage] = useState("");
  async function logout() {
    const response = await fetch("/api/auth/logout", { method: "POST" });
    if (!response.ok) {
      setMessage("Sign out failed. Please try again.");
      return;
    }
    router.push("/");
    router.refresh();
  }
  return <><button onClick={logout}>Sign out</button>{message && <p role="alert">{message}</p>}</>;
}
