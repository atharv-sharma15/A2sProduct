import type { Metadata } from "next";
import { CONTACT_EMAIL, LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Terms of Service · A2S" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service">
      <p>By using A2S you agree to these terms. If you don&apos;t agree, please don&apos;t use the app.</p>

      <h2>What A2S does</h2>
      <p>
        A2S lets you record brand collaborations, get reminders when payments are due, and draft and send emails to
        brands. Drafts are written by AI and may contain mistakes: read every email before you send it. You are
        responsible for the emails you send.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>You must be 18 or older.</li>
        <li>Keep access to your phone number or Google account secure. You are responsible for activity on it.</li>
        <li>You may delete your account at any time in Settings.</li>
      </ul>

      <h2>Acceptable use</h2>
      <ul>
        <li>Only email people you have a real business relationship with.</li>
        <li>Don&apos;t use A2S for spam, harassment, threats or anything illegal.</li>
        <li>Don&apos;t try to access other people&apos;s data or disrupt the service.</li>
      </ul>
      <p>We may suspend accounts that break these rules.</p>

      <h2>Your content</h2>
      <p>
        You own the information you add. You let us store and process it only to run A2S for you, as described in
        our <a href="/privacy">Privacy Policy</a>.
      </p>

      <h2>No guarantees</h2>
      <p>
        A2S is provided &quot;as is&quot;. We work to keep it running and accurate, but we don&apos;t guarantee that
        reminders or emails will always be delivered, or that brands will pay. A2S is not legal or financial advice.
      </p>

      <h2>Limitation of liability</h2>
      <p>
        To the extent the law allows, we are not liable for indirect losses, lost payments or lost data arising from
        your use of A2S.
      </p>

      <h2>Changes</h2>
      <p>We may update these terms. Continuing to use A2S after a change means you accept the new terms.</p>

      <h2>Law</h2>
      <p>These terms are governed by the laws of India.</p>

      <h2>Contact</h2>
      <p>
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
      </p>
    </LegalPage>
  );
}
