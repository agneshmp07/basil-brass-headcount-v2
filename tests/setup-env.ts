/** Runs in every test worker: no test may reach the live database or a real email provider through the app's settings. */
for (const k of ["DATABASE_URL", "EMAIL_PROVIDER", "NEXT_PUBLIC_UPLOAD_OPEN"]) delete process.env[k];
