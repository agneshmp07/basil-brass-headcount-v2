"use client";
import { useState } from "react";

/** One button that POSTs to an admin route with the passcode typed on the page. */
export function ActionButton({ url, label }: { url: string; label: string }) {
  const [msg, setMsg] = useState("");
  return (
    <span>
      <button onClick={async () => {
        const passcode = window.prompt("Admin passcode") ?? "";
        const res = await fetch(url, { method: "POST", headers: { "x-admin-passcode": passcode } });
        const j = await res.json().catch(() => ({}));
        setMsg(res.ok ? "Done" : j.message ?? "Failed");
        if (res.ok) window.location.reload();
      }}>{label}</button> {msg}
    </span>
  );
}
