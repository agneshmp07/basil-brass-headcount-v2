/** One job: the dashboard's sign-in cookie. Its value is derived from ADMIN_PASSCODE, so changing the passcode signs everyone out. */
import { createHash } from "node:crypto";
import { safeEqual } from "../auth";

export const DASH_COOKIE = "bb_dash";
export const dashToken = (passcode = process.env.ADMIN_PASSCODE ?? "") =>
  passcode ? createHash("sha256").update(`basil-brass-dashboard:${passcode}`).digest("hex") : "";
export const isSignedIn = (cookie: string | undefined) => safeEqual(cookie ?? "", dashToken());
