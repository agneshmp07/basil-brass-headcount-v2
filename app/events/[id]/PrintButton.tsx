"use client";

export function PrintButton() {
  return <button className="go" onClick={() => window.print()}>🖨 Print kitchen sheet</button>;
}
