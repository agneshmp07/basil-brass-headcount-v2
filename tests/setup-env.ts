/** Runs in every test worker: no test may reach the live database or a real email provider through the app's settings. */
for (const k of ["DATABASE_URL", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "EMAIL_PROVIDER"]) delete process.env[k];
