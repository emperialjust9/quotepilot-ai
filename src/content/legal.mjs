// In-app legal pages.
//
// PRIVACY_HTML and TERMS_HTML carry the counsel-cleared texts produced by
// the Step 7 in-house counsel pass of 2026-11-29 (Activation Runbook,
// Step 7): Elias Sterling (General Counsel), David Chen (Compliance),
// Celeste Moreau (reviewing). That pass reconciled Privacy §3 with the
// gated messaging build, named every provider, resolved every bracketed
// placeholder in the 2026-11-25 privacy draft and the 2026-11-27 terms
// draft, and drafted Terms §6. The Step 7 counsel memo is filed in Drive
// (QuotePilot folder) as Step7_Counsel_Memo_2026-11-29.md.
//
// Price provenance (preserved from PR #3 for counsel): QuotePilot is
// $49/month billed through Gumroad — founder-ruled Nov 29, 2026; raised
// from $19/month, founder-ruled Nov 25, 2026.
//
// Status: counsel-cleared copy. Publication still requires the founder's
// authorization (Runbook Step 7, item 4): these texts are not in force
// until this change is merged and redeployed on that authorization.

const page=(title,body)=>`<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>${title} — QuotePilot</title><link rel="stylesheet" href="/app.css"/></head>
<body><div class="login-wrap"><section class="login-card" style="max-width:760px"><div class="eyebrow">THE RUSSELL MADISON GROUP, LLC</div>${body}<p class="fine"><a href="/">Back to QuotePilot</a></p></section></div></body></html>`;

export const PRIVACY_HTML=page('Privacy Policy',`
<h1>QuotePilot — Privacy Policy</h1>
<p>Operating entity: "The Russell Madison Group", LLC (New York) — "TRMG", "we", "us". Product: QuotePilot (SaaS) — RM Software. Effective date: the date this policy is first published at the address in Section 8.</p>
<p>This Privacy Policy describes how "The Russell Madison Group", LLC handles information in connection with <b>QuotePilot</b>, quote and proposal drafting for service businesses.</p>
<h2>1. Information we process</h2>
<ul>
<li>Account data. Email address, password (stored only as a salted hash — see Section 4), account role, email-verification state, and account and business identifiers for the customer account.</li>
<li>Quote / proposal content data. Business details, line items, pricing figures, and draft quote or proposal text that the customer enters or that the product generates. Quotes are drafts; the customer verifies all pricing before sending.</li>
<li>Estimate processing data. Quote content is processed by QuotePilot's built-in pricing engine, which calculates estimates deterministically from the customer's own pricing rules. QuotePilot does not use third-party AI services.</li>
<li>Operational data. Internal task and workflow records created in the course of operating the service.</li>
</ul>
<h2>2. How we use information</h2>
<p>We use the information above solely to operate QuotePilot: creating and returning quote and proposal drafts to the customer, maintaining the customer's account, and reviewing the service's own performance. We do not sell personal information. We do not use customer data for third-party advertising, and we do not build profiles of third-party individuals named in customer content.</p>
<h2>3. Sharing</h2>
<p>We do not share account, content, or operational data with third parties, except (a) with Gumroad, the checkout of record, as required to process payment; and (b) with the infrastructure providers that host and run QuotePilot — Vercel (application hosting), Airtable (database and storage), and Neon (security-state database) — under their standard security terms, solely to run the product. When email sending is enabled for QuotePilot, email is sent through Google Workspace SMTP, sending as admin@therussellmadisongroup.com, and Google processes message content solely to deliver it. QuotePilot does not send SMS text messages and uses no SMS service provider.</p>
<h2>4. Security</h2>
<p>Access to QuotePilot is restricted to authorized users through authenticated sign-in. Passwords are stored only as salted scrypt hashes and are never displayed after they are saved. Sign-in sessions use signed session cookies protected by CSRF and origin checks, and sign-in is rate-limited to resist automated attacks. Customer data is scoped to the customer's own business account. Data is transmitted over encrypted (TLS) connections only. (Security controls confirmed against the production codebase by engineering audit, 2026-11-27.)</p>
<h2>5. Retention and deletion</h2>
<p>Account and content data are retained while the customer's account remains active. After an account is closed, or when the customer asks us to delete their data, we delete account and content data within 30 days, and from backups within 90 days, except for records we must keep by law. Customers may delete their own quotes and proposals inside the product, and may request deletion of their account and data by emailing the contact below.</p>
<h2>6. Cookies</h2>
<p>QuotePilot uses only essential session cookies required to keep authorized users signed in. It does not use advertising or cross-site tracking cookies.</p>
<h2>7. Children</h2>
<p>QuotePilot is not directed to children. You must be 18 years or older to use it, and we do not knowingly collect information from anyone under 18.</p>
<h2>8. Changes to this policy</h2>
<p>We may update this Privacy Policy from time to time. The effective date at the top will be revised when changes are made, and the current version will always be available at https://quotepilot-ai-lime.vercel.app/privacy. When we make a material change, we will tell users by posting a notice at the publication URL with a new effective date, and by email or in-product notice where the product has that channel.</p>
<h2>9. Contact</h2>
<p>"The Russell Madison Group", LLC — Email: admin@therussellmadisongroup.com. Support for all products: admin@therussellmadisongroup.com.</p>`);

export const TERMS_HTML=page('Terms of Service',`
<h1>QuotePilot — Terms of Service</h1>
<p>Provided by "The Russell Madison Group", LLC ("TRMG"). These terms take effect on the date they are first published at this page.</p>
<h2>1. The service</h2>
<p>QuotePilot is an operator workspace for service businesses, provided by "The Russell Madison Group", LLC ("TRMG"). It records customer inquiries, calculates estimates with a deterministic pricing engine using the business's own pricing rules, supports an internal approval workflow, records booking requests and — when the business enables it — booking confirmations, and prepares and — when the business enables it — sends customer follow-ups and estimates. QuotePilot does not use artificial intelligence; every price is computed from the business's own rules by a fixed formula.</p>
<h2>2. Accounts</h2>
<p>Accounts are issued per business. The business is responsible for its users' activity and for keeping credentials confidential. Self-serve signup, where enabled, creates an account in onboarding status; TRMG may suspend accounts that violate these terms.</p>
<h2>3. Pricing and payment</h2>
<p>QuotePilot is offered at $49 per month, billed through Gumroad, the checkout of record. Estimates QuotePilot calculates for a business's own customers are that business's responsibility: the business must verify pricing, scope, and availability before relying on or sending any estimate. A booking confirmation recorded in QuotePilot is the business's own confirmation to its customer; QuotePilot does not check any external availability system.</p>
<h2>4. Customer communications</h2>
<p>Customer messaging (email and SMS) is disabled unless the business's deployment enables it. When enabled, the business is responsible for having its customers' consent to be contacted and for honoring opt-outs; QuotePilot records consent and opt-out state on each lead and refuses sends that lack consent.</p>
<h2>5. Acceptable use</h2>
<p>Do not use QuotePilot to send unsolicited bulk messages, to upload executable or malicious files, or to store unlawful content. Uploads are limited to the file types and sizes the product accepts.</p>
<h2>6. Availability, liability, and governing law</h2>
<p>QuotePilot is provided "as is" and "as available." TRMG does not guarantee that the service will be uninterrupted, error-free, or available at any particular time, and may modify, suspend, or discontinue features on reasonable notice posted at this page. To the maximum extent permitted by law, TRMG disclaims all implied warranties, including merchantability, fitness for a particular purpose, and non-infringement.</p>
<p>To the maximum extent permitted by law, TRMG's total liability arising out of or relating to QuotePilot is limited to the amounts the customer paid for QuotePilot in the twelve months before the claim arose, and neither party is liable for indirect, incidental, consequential, special, or punitive damages, or for lost profits or revenue. Nothing in these terms limits liability that cannot be limited under applicable law.</p>
<p>The customer agrees to indemnify TRMG against third-party claims, damages, and reasonable costs arising from the customer's content, from estimates or messages the customer sends using QuotePilot, or from the customer's failure to obtain the consent required under Section 4.</p>
<p>These terms are governed by the laws of the State of New York, without regard to its conflict-of-laws rules. Any dispute arising out of or relating to QuotePilot or these terms will be brought exclusively in the state or federal courts located in New York, and the parties consent to personal jurisdiction there.</p>
<h2>7. Changes</h2>
<p>TRMG may update these terms; the current version will be posted at this page with its effective date.</p>
<h2>8. Contact</h2>
<p>"The Russell Madison Group", LLC — admin@therussellmadisongroup.com.</p>`);
