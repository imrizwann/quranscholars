// Copy for the public course page. Keep claims in line with /course-policy.
import { formatPrice } from "@/lib/format-price.js";

// Section links under the hero. Sections that a course does not show (for
// example reviews before the first review) are left out by the page.
export const courseSections = [
  { id: "course-overview", label: "Overview" },
  { id: "course-fit", label: "Who it's for" },
  { id: "course-curriculum", label: "Curriculum" },
  { id: "course-instructor", label: "Instructor" },
  { id: "course-reviews", label: "Reviews" },
  { id: "course-faq", label: "FAQ" },
];

const listText = (items) =>
  items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

// Questions a learner asks before buying. Every answer comes from the course
// itself or from platform rules (access, certificates, refunds), so a question
// is left out when the course has nothing true to say about it.
export function courseFaqs(
  course,
  { freeLessons = 0, requirements = [], enrolled = false } = {},
) {
  const paid = course.price.current > 0;
  const level = course.level !== "Not specified" ? course.level : null;
  const language =
    course.language && course.language !== "Not specified"
      ? course.language
      : null;
  const beginner = level && /beginner|all levels/i.test(level);
  const previews = [
    course.trailerVideo && "the introduction video",
    freeLessons > 0 &&
      (freeLessons === 1
        ? "1 free preview lesson"
        : `${freeLessons} free preview lessons`),
  ].filter(Boolean);
  return [
    level && {
      question: "Is this course suitable for beginners?",
      answer: beginner
        ? "Yes. This course is made for beginners. It starts with the basics and builds up step by step, so you can follow it even if you are new to the subject."
        : `This course is marked as ${level}. Read "Is This Course Right for You?" above to check that it matches where you are now.`,
    },
    requirements.length > 0 && {
      question: "Do I need any prior knowledge?",
      answer: `Your instructor recommends: ${requirements
        .slice(0, 3)
        .map((item) => (/[.!?]$/.test(item) ? item : `${item}.`))
        .join(" ")}`,
    },
    language && {
      question: "In which language are the lessons taught?",
      answer: `The lessons are taught in ${language}.`,
    },
    {
      question: "Are the classes recorded or live?",
      answer:
        "All lessons are recorded videos. There are no live classes to attend, so you can learn at any time and at your own pace.",
    },
    !enrolled &&
      paid && {
        question: "Is it a one-time payment?",
        answer: `Yes. You pay ${formatPrice(course.price.current, course.price.currency)} once. There is no monthly subscription and nothing to renew.`,
      },
    {
      question: "How long can I access this course?",
      answer:
        "One payment gives you access to the course's recorded video lessons with no fixed expiry, on all your devices.",
    },
    {
      question: "Can I learn on my phone?",
      answer:
        "Yes. Lessons play in your browser on a phone, tablet or computer. Your progress is saved to your account, so you can pick up where you left off on any device.",
    },
    {
      question: "Can I watch the lessons more than once?",
      answer:
        "Yes. You can rewatch any lesson as often as you like, and your place in each lesson is saved.",
    },
    {
      question: "Will I get a certificate?",
      answer:
        "Yes. When you complete every lesson, you can create a certificate of completion with your name, the course title and your instructor, and download it as a PDF.",
    },
    !enrolled &&
      previews.length > 0 && {
        question: "Can I watch some lessons for free first?",
        answer: `Yes. You can watch ${listText(previews)} on this page before you enroll, without creating an account.`,
      },
    !enrolled && {
      question: paid
        ? "How soon can I start after paying?"
        : "How do I start after enrolling?",
      answer: paid
        ? "As soon as your payment is confirmed, the course opens and appears in My learning. Open it and begin with the first lesson."
        : "As soon as you enroll, the course appears in My learning. Open it and begin with the first lesson.",
    },
    paid && {
      question: "What if I have a problem with the payment?",
      answer:
        "We are happy to help. Chat with us on WhatsApp or contact our team. If money was taken but the course did not open, please do not pay again: use Check payment status on this page, or send us the payment reference from Purchases in your dashboard.",
      whatsapp: true,
    },
    paid && {
      question: "Can I get a refund?",
      answer:
        "Yes. You can request a refund within 7 days of purchase if you have not started the course. Watching the free introduction video or preview lessons does not count.",
      link: {
        to: "/course-policy",
        label: "Read the access and refund policy",
      },
    },
  ].filter(Boolean);
}

// Show this many outcomes before "Show all".
export const OUTCOME_PREVIEW = 8;
