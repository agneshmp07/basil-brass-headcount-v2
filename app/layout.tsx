import type { ReactNode } from "react";
import "./globals.css";
import "./effects.css";
import "./restaurant.css";
import Fx from "./Fx";

export const metadata = { title: "Basil & Brass Headcount" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Fx />
        <div className="curtain" aria-hidden="true" />
        {children}
      </body>
    </html>
  );
}
