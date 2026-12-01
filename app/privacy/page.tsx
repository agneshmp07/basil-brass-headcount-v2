/** Privacy policy: what Basil & Brass Headcount does with guest data and the host's Gmail. Linked from the home page and the Google sign-in screen. */
export const metadata = { title: "Privacy policy · Basil & Brass Headcount" };

export default function Privacy() {
  return (
    <main>
      <h1>Privacy policy</h1>
      <p>Basil &amp; Brass Headcount helps one event host collect RSVPs by email and produce a final headcount. This page explains what it does with data.</p>

      <h2>What we store</h2>
      <ul>
        <li>The guest list the host uploads: guest names, email addresses and VIP flags, plus the event details.</li>
        <li>The invitations, reminders and other emails the app sends, and the replies guests send back.</li>
        <li>What each reply was understood to say: attending or not, number of plus-ones, and dietary requirements.</li>
      </ul>

      <h2>How the host&apos;s Gmail is used</h2>
      <ul>
        <li>The host signs in with Google so the app can send event emails from the host&apos;s own Gmail address.</li>
        <li>The app reads only guests&apos; replies: messages addressed to the event&apos;s reply addresses (the host&apos;s address with a <code>+rsvp-</code> tag). It does not read, change or delete any other email in the mailbox.</li>
        <li>Google user data is used only to run the RSVP process for the host. It is not sold, shared with third parties, or used for advertising.</li>
      </ul>

      <h2>Processing replies</h2>
      <p>The text of a guest&apos;s reply is sent to a language model service to understand the RSVP (yes/no, plus-ones, dietary needs). It is used only for that purpose.</p>

      <h2>Who can see it</h2>
      <p>Only the event host. Guest data is never emailed to anyone other than the guest it belongs to and the host.</p>

      <h2>Keeping and deleting data</h2>
      <p>Data is kept so the host can review past events. To have an event&apos;s data deleted, or to stop receiving emails, reply to any event email and say so, or contact the event host. Guests can reply &quot;stop&quot; at any time to receive no further emails.</p>

      <p><a href="/">Back to the home page</a></p>
    </main>
  );
}
