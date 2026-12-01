// Checks the env vars the app needs before a real run. Exit 1 on any error. Run: node --env-file=.env.local scripts/check-env.mjs
const PROVIDERS = ["fake", "postmark", "resend", "smtp"];

/** Returns { errors, warnings } for the given env. Pure, so it can be tested. */
export function checkEnv(env) {
  const errors = [];
  const warnings = [];
  const set = (k) => Boolean(env[k]?.trim());
  const need = (keys, why) => keys.forEach((k) => { if (!set(k)) errors.push(`${k} is required ${why}`); });

  need(["ADMIN_PASSCODE", "CRON_SECRET", "INBOUND_WEBHOOK_SECRET"], "for any run");
  if (!set("LLM_API_KEY") && !set("OPENROUTER_API_KEY")) errors.push("LLM_API_KEY or OPENROUTER_API_KEY is required for any run");

  const provider = env.EMAIL_PROVIDER?.trim() || "fake";
  if (!PROVIDERS.includes(provider)) errors.push(`EMAIL_PROVIDER=${provider} is unknown (use ${PROVIDERS.join(" | ")})`);
  else if (provider === "fake") warnings.push("EMAIL_PROVIDER is fake: no real email is sent");
  else if (provider === "postmark") need(["POSTMARK_TOKEN"], "when EMAIL_PROVIDER=postmark");
  else if (provider === "resend") need(["RESEND_API_KEY", "RESEND_WEBHOOK_SECRET"], "when EMAIL_PROVIDER=resend");
  else {
    need(["SMTP_USER"], "when EMAIL_PROVIDER=smtp");
    const oauth = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH_TOKEN"].every(set);
    if (!oauth && !set("SMTP_PASS")) errors.push("EMAIL_PROVIDER=smtp needs SMTP_PASS or the GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET/GOOGLE_REFRESH_TOKEN set");
  }

  if (!set("DATABASE_URL")) warnings.push("no DATABASE_URL: state is in memory and lost on restart");

  if (!set("FROM_EMAIL") || !set("INBOUND_DOMAIN")) errors.push("FROM_EMAIL and INBOUND_DOMAIN are required");
  else if (env.FROM_EMAIL.endsWith("@example.com") || env.INBOUND_DOMAIN.endsWith("example.com")) warnings.push("FROM_EMAIL or INBOUND_DOMAIN still uses example.com");

  const mode = env.ALLOCATION_MODE?.trim() || "first_fit";
  if (!["first_fit", "strict"].includes(mode)) errors.push(`ALLOCATION_MODE=${mode} is unknown (use first_fit | strict)`);

  return { errors, warnings };
}

if (process.argv[1]?.endsWith("check-env.mjs")) {
  const { errors, warnings } = checkEnv(process.env);
  for (const w of warnings) console.warn(`warn: ${w}`);
  for (const e of errors) console.error(`error: ${e}`);
  if (errors.length) { console.error(`${errors.length} error(s). Fix .env.local and rerun.`); process.exit(1); }
  console.log("env ok");
}
