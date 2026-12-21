import {
  HandHeart,
  ShieldCheck,
  SlidersHorizontal,
  LockKeyhole,
} from "lucide-react";
import { Link } from "react-router-dom";
import MarketingHero from "@/components/marketing/MarketingHero.jsx";
import LegalDocument from "@/components/legal/LegalDocument.jsx";

const LAST_UPDATED = "21 December 2026";
const EMAIL = "contact@darslearn.com";

const summary = [
  {
    icon: HandHeart,
    title: "Only what we need",
    text: "We collect what is needed to run your account, deliver your courses, and process payments.",
  },
  {
    icon: LockKeyhole,
    title: "Never sold",
    text: "We never sell your personal information. We use Meta's advertising tools to measure our ads, and you can opt out at any time.",
  },
  {
    icon: SlidersHorizontal,
    title: "You stay in control",
    text: "Update your details at any time, or ask us for a copy or deletion.",
  },
];

const sections = [
  {
    id: "information",
    title: "Information we collect",
    paragraphs: ["Depending on how you use DarsLearn, we collect:"],
    items: [
      "Account details: your name, email address, and password (stored only as a secure hash), or your Google account if you log in with Google, plus a profile photo if you add one.",
      "Profile details you choose to add, such as gender, city, state, country, and preferred language.",
      "Learning activity: your enrollments, the lessons you watch and your progress, quiz attempts and results, private notes, and course reviews.",
      "Questions you ask an instructor about a lesson, and the replies.",
      "Certificates you create: the name you enter, the course and instructor, your completion date, and a certificate ID.",
      "Purchase records: the course, amount, payment status, and the payment reference from our payment provider. Card and bank details are entered with the payment provider, not stored by DarsLearn.",
      "Messages you send us through the contact form or by email.",
      "For instructors: application details (name, email, teaching background, languages) and documents submitted for review, course content, the social profile links you add, earnings and payout records, and which version of the Instructor Agreement you accepted and when.",
      "Technical information such as device and browser type, IP address, login sessions, and error logs.",
      "Advertising details: if you reach DarsLearn from one of our ads or campaign links, the campaign source and name in that link and Meta's click reference, plus the advertising cookies described below.",
      "Visit statistics for our public pages, such as the home page and course pages: the page opened, the website the visit came from, the country, the type of device and browser, and how fast the page loaded. We use them as totals, not to identify you.",
    ],
  },
  {
    id: "use",
    title: "How we use your information",
    items: [
      "Create and secure your account, including email verification and password resets.",
      "Give you access to the courses you enroll in, save your progress, and let you continue where you left off.",
      "Create your certificates and let others check that they are genuine.",
      "Process payments, send receipts, and handle refund requests. Your viewing activity is used to check refund eligibility.",
      "Send essential emails, such as purchase confirmations and important account notices.",
      "Send a reminder if you start paying for a course and do not finish. Every reminder has an unsubscribe link.",
      "After you register, send a few emails about our courses, such as an invitation to watch a free lesson. You can unsubscribe from them in any of these emails.",
      "Deliver your questions to your instructor and the replies to you, and tell you about a new message by email. You can unsubscribe from these emails.",
      "Review instructor applications and pay instructors their earnings.",
      "Prevent fraud, account sharing, and misuse, and meet our legal obligations.",
      "Improve reliability, accessibility, and the learning experience.",
      "Count visits to our public pages, to see which pages and links bring people to DarsLearn.",
      "Measure how well our Facebook and Instagram ads work, show them to people likely to be interested, avoid showing them to existing learners, and reach people similar to our learners.",
    ],
  },
  {
    id: "visibility",
    title: "What others can see",
    items: [
      "The instructor of a course you enroll in can see your name, email address, profile photo, enrollment date, progress, and quiz results for that course.",
      "Reviews you post (rating, comment, and your first name and last initial) are public on the course page.",
      "Instructor profiles (name, photo, biography, and teaching details) are shown publicly on course pages.",
      "Certificates: anyone who has a certificate's link or ID can see the name you entered, the course, the instructor, and the completion and issue dates. We ask search engines not to list these pages. Creating a certificate is optional.",
      "Your notes are private to you.",
      "Questions about a lesson are private between you and the instructor of the course. Our team opens a conversation only when needed, for example after a complaint.",
      "If you allow it, your instructor can share a question and its answer, without your name, with the other learners of the course. You can take this back at any time, and the shared copy is removed.",
    ],
  },
  {
    id: "providers",
    title: "Service providers",
    paragraphs: [
      "We use trusted providers to run DarsLearn. Each receives only the information it needs to provide its service:",
    ],
    items: [
      "Payments: Razorpay",
      "Video and file storage and delivery, and producing certificate PDFs: Cloudflare",
      "Database hosting: MongoDB Atlas",
      "Background processing: Redis Cloud",
      "Email delivery: Resend",
      "Login with Google, if you choose it: Google",
      "Visit statistics: Cloudflare Web Analytics",
      "Advertising measurement: Meta Platforms (Facebook and Instagram)",
    ],
    note: "We do not sell personal information. We may disclose information when the law requires it, or when needed to protect learners, instructors, or the platform.",
  },
  {
    id: "advertising",
    title: "Advertising on Facebook and Instagram",
    paragraphs: [
      "We advertise DarsLearn on Facebook and Instagram, which are run by Meta Platforms. To learn whether our ads work and to show them to the right people, we use the Meta Pixel on our public pages, such as the home page and course pages, and Meta's Conversions API from our servers. The Pixel does not run inside your lessons, your dashboard, or your certificates. These tools share the following with Meta:",
    ],
    items: [
      "Actions on DarsLearn: visiting our pages, viewing a course, signing up, starting a checkout, and completing a purchase, with the price or amount and currency.",
      "Details that help Meta match these actions to a Facebook or Instagram account: your email address, your country, and an account reference, each scrambled with a one-way hash before it is sent, plus your IP address, browser and device details, and Meta's cookies.",
    ],
    note: "We never send Meta your lessons, progress, notes, quiz results, certificates, messages, or card and bank details. Because the Pixel sees which of our pages you open, Meta can see the address of a course page you visit. Meta uses what it receives under its own privacy policy and may combine it with what it already knows about your accounts.",
  },
  {
    id: "advertising-choices",
    title: "Your advertising choices",
    paragraphs: [
      <>
        The quickest way to opt out is the{" "}
        <Link to="/ad-choices" className="cw-text-link">
          Ad choices page
        </Link>
        , also linked at the bottom of every page. Your choice is saved on your
        account and on that browser.
      </>,
    ],
    items: [
      "These tools never run for visitors in the European Union, the rest of the European Economic Area, the United Kingdom, or Switzerland, or when we cannot tell which country you are in.",
      `You can also email ${EMAIL} and we will stop sharing your account's actions with Meta. This does not affect your account or your courses.`,
      "Change your ad settings in your Facebook or Instagram account.",
      "Clear or block Meta's cookies in your browser settings, or use a browser or extension that blocks ad trackers. DarsLearn works the same without them.",
    ],
  },
  {
    id: "international",
    title: "Where your information is processed",
    paragraphs: [
      "Some of the providers above, including Meta, store or process information outside your country, for example in the United States or Europe. We choose providers that commit to protecting the information they handle for us.",
    ],
  },
  {
    id: "retention",
    title: "How long we keep information",
    paragraphs: [
      "We keep your account and learning information while your account is active. Purchase and payment records are kept for as long as accounting, tax, and other legal requirements need them, even after an account is deleted.",
      "Your questions about lessons, with the replies and any shared copy, are deleted when you delete the question or your account.",
      "Certificates are kept while your account is active. If a payment is refunded or disputed, its certificate is withdrawn and its public page no longer shows your details. Deleting your account removes your certificates and their public pages, and the stored PDF files are deleted. Copies you have already downloaded or shared are not affected.",
      "Records of which version of the Instructor Agreement an instructor accepted, and when, are kept as legal records even after an account is deleted. They contain only an account reference, the version and the date.",
      "Advertising details linked to your account, such as the campaign you came from, are deleted when you delete your account. We keep our own record of each event sent to Meta for 14 days, to check that it was delivered, and then delete it automatically. Information already sent to Meta is kept under Meta's own policy.",
      "We keep a record of each optional email, such as a reminder, for 180 days, so we do not send it twice. It does not contain your email address or the text of the email, and it is deleted with your account.",
      "Some records may also be kept to resolve disputes or prevent misuse. When information is no longer needed, we delete or anonymise it.",
    ],
  },
  {
    id: "security",
    title: "How we protect it",
    items: [
      "Passwords are stored only as secure hashes, never in readable form.",
      "Course videos and files are delivered through protected, time-limited links.",
      "Access to personal records is limited to people who need it for their role.",
    ],
    note: "No online service can promise perfect security. If you notice anything suspicious on your account, change your password and contact us.",
  },
  {
    id: "children",
    title: "Children",
    paragraphs: [
      "If a learner is under 18, a parent or guardian should create or supervise the account. Parents and guardians can contact us to see, correct, or delete their child's information.",
    ],
  },
  {
    id: "rights",
    title: "Your choices and rights",
    paragraphs: [
      "Depending on where you live and the laws that apply, you can:",
    ],
    items: [
      "See and correct your details. Most can be updated yourself in Profile and Settings.",
      "Ask for a copy of the personal information we hold about you.",
      "Ask us to delete your information, where the law allows it.",
      "Stop optional emails, such as reminders, with the unsubscribe link in any of them.",
      "Ask us to stop sharing your activity with Meta for advertising.",
      "Raise a concern about how your information is handled.",
    ],
    note: `To make a request, email ${EMAIL} from your registered email address so we can verify it is you.`,
  },
  {
    id: "cookies",
    title: "Cookies and browser storage",
    paragraphs: [
      "We use essential cookies and browser storage to keep you logged in, protect your account, and remember your preferences. If you block them, signing in and some features will stop working.",
      "We also use advertising cookies from Meta, such as _fbp and _fbc, to measure our ads, as explained in Advertising on Facebook and Instagram. Blocking these does not affect how DarsLearn works.",
      "A cookie named dl_region remembers your country for 24 hours, so we know whether these advertising tools may run where you are. It is not used for anything else.",
      "Our visit statistics from Cloudflare Web Analytics do not use cookies or browser storage. They do not run inside your lessons, your dashboard, or your certificates.",
    ],
  },
  {
    id: "changes",
    title: "Changes to this policy",
    paragraphs: [
      `We may update this policy as DarsLearn grows. The date at the top shows when it last changed. If a change is significant, we will let you know by email or on the website.`,
    ],
  },
];

export default function PrivacyPolicy() {
  return (
    <main className="bg-[#fbfcfa] text-[#172b24]">
      <MarketingHero
        eyebrow="Privacy and data protection"
        title="Your information, explained clearly."
        description="How DarsLearn collects, uses, shares, and protects personal information when you browse our website, create an account, learn, teach, or contact us."
        icon={ShieldCheck}
        primaryAction={{ to: "/contact", label: "Contact us about privacy" }}
        secondaryAction={{ to: "/course-policy", label: "Refund policy" }}
        highlights={[
          { label: "Last updated", value: LAST_UPDATED },
          {
            label: "Applies to",
            value: "The DarsLearn website, accounts, courses, and support",
          },
          { label: "Privacy contact", value: EMAIL },
        ]}
        labelledBy="privacy-title"
      />
      <LegalDocument
        summary={summary}
        sections={sections}
        contact={{
          title: "Questions about your information?",
          text: "For access, correction, or deletion requests, or any privacy question, contact us with enough detail to identify your account.",
          email: EMAIL,
        }}
      >
        <p className="text-sm text-muted-foreground">
          See also our{" "}
          <Link to="/course-policy" className="cw-text-link">
            refund and cancellation policy
          </Link>
        </p>
      </LegalDocument>
    </main>
  );
}
