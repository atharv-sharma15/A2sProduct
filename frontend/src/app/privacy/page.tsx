import type { Metadata } from "next";
import { CONTACT_EMAIL, LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Privacy Policy · A2S" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <p>
        A2S helps creators keep track of brand collaborations and send payment reminders. This policy explains what
        we collect, why, and the choices you have.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>
          <b>Account:</b> your phone number or Google account (through Firebase Authentication), and the name, email
          and social handle you enter in your profile.
        </li>
        <li>
          <b>Your collabs:</b> brand names, contact names, contact emails and phone numbers, amounts, due dates,
          deliverables, notes and payment status that you add.
        </li>
        <li>
          <b>Gmail (only if you connect it):</b> your Gmail address and a permission token that lets A2S send the
          emails you approve. We store the token encrypted.
        </li>
        <li>
          <b>Notifications:</b> a push token for your browser or phone, so we can remind you when a payment is due.
        </li>
        <li>
          <b>Emails sent through A2S:</b> the recipient, subject and time, so you can see what was sent.
        </li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To show your collabs and remind you when payments are due.</li>
        <li>
          To draft emails. When you ask the email agent for a draft, the details of that collab and your instruction
          are sent to our AI provider (Anthropic) to write the draft. They are not used to train AI models.
        </li>
        <li>To send an email from your Gmail, only when you tap Send.</li>
      </ul>
      <p>We do not sell your data, show ads, or share it with anyone except the service providers below.</p>

      <h2>Gmail access</h2>
      <p>
        A2S asks only for permission to <b>send</b> email (the gmail.send scope). We cannot read, search or delete
        any email in your inbox. A2S sends an email only when you tap Send, to the brand contact you chose.
      </p>
      <p>
        A2S&apos;s use and transfer of information received from Google APIs will adhere to the{" "}
        <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">
          Google API Services User Data Policy
        </a>
        , including the Limited Use requirements. Data from Google APIs is not used for advertising, is not sold, and
        is not used to train AI models. You can disconnect Gmail at any time in Settings, or from your{" "}
        <a href="https://myaccount.google.com/permissions" target="_blank" rel="noreferrer">
          Google account
        </a>
        .
      </p>

      <h2>Service providers</h2>
      <ul>
        <li>Google Firebase: login and push notifications.</li>
        <li>Google Gmail API: sending the emails you approve.</li>
        <li>Anthropic: writing email drafts.</li>
        <li>Vercel, Render and Neon: hosting the app, server and database.</li>
      </ul>

      <h2>Keeping and deleting your data</h2>
      <p>
        We keep your data while your account exists. You can delete your account in <b>Settings → Delete account</b>
        : this permanently removes your profile, collabs, email history, Gmail connection and devices. You can also
        email us to ask for deletion.
      </p>

      <h2>Security</h2>
      <p>
        Data travels over HTTPS. Gmail tokens are stored encrypted. Only you can see your collabs once you are
        logged in.
      </p>

      <h2>Children</h2>
      <p>A2S is not meant for anyone under 18.</p>

      <h2>Changes</h2>
      <p>If we change this policy, we will update the date above and tell you in the app for important changes.</p>

      <h2>Contact</h2>
      <p>
        Questions or requests: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
      </p>
    </LegalPage>
  );
}
