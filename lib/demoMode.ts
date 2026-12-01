/**
 * Local demo mode (NEXT_PUBLIC_UPLOAD_OPEN=1): no upload passcode.
 * Never set it on a public deployment: anyone could then upload a list and send email from the host's account.
 */
export const demoMode = () => process.env.NEXT_PUBLIC_UPLOAD_OPEN === "1";
