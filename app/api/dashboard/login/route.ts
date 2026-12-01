import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/auth";
import { DASH_COOKIE, dashToken } from "@/lib/dashboard/session";

/** Sign in to the dashboard with ADMIN_PASSCODE (form post), or sign out (signout=1). */
export async function POST(req: Request) {
  const form = await req.formData();
  const to = new URL("/dashboard", req.url);
  if (form.get("signout")) {
    const res = NextResponse.redirect(to, 303);
    res.cookies.delete(DASH_COOKIE);
    return res;
  }
  if (!safeEqual(String(form.get("passcode") ?? ""), process.env.ADMIN_PASSCODE ?? "")) {
    to.searchParams.set("wrong", "1");
    return NextResponse.redirect(to, 303);
  }
  const res = NextResponse.redirect(to, 303);
  res.cookies.set(DASH_COOKIE, dashToken(), { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 12 });
  return res;
}
