import {
  BookMarked,
  CalendarHeart,
  HouseHeart,
  Globe2,
  HandHeart,
  HeartHandshake,
  Languages,
  MessageCircleQuestion,
  Sparkles,
  UsersRound,
} from "lucide-react";

export const serviceCatalog = [
  {
    slug: "interactive-lessons",
    label: "Interactive lessons",
    category: "Learning support",
    icon: MessageCircleQuestion,
    shortDescription:
      "Teacher-guided sessions built around questions, practice, and actionable feedback.",
    hero: "Turn every lesson into a guided conversation.",
    audience:
      "Learners who benefit from direct explanation, practice, and accountability.",
    outcomes: [
      "Ask questions in context",
      "Practise with teacher feedback",
      "Leave with a clear next step",
    ],
    includes: [
      "Small-group discussion",
      "Guided recitation or concept practice",
      "Session notes and follow-up direction",
    ],
    delivery:
      "Available alongside selected live classes and mentoring programs.",
  },
  {
    slug: "educational-resources",
    label: "Educational resources",
    category: "Learning support",
    icon: BookMarked,
    shortDescription:
      "Structured notes, practice material, and study guidance that reinforce your course work.",
    hero: "Reliable study resources, organised around your learning goals.",
    audience:
      "Students and families looking for focused material without information overload.",
    outcomes: [
      "Review important concepts",
      "Build a repeatable study routine",
      "Find relevant material faster",
    ],
    includes: [
      "Course-aligned study notes",
      "Revision prompts and checklists",
      "Age-appropriate learning references",
    ],
    delivery:
      "Resources are provided through relevant courses and learner support channels.",
  },
  {
    slug: "spiritual-development",
    label: "Spiritual development",
    category: "Guidance",
    icon: Sparkles,
    shortDescription:
      "Practical programs that connect Islamic knowledge with worship, character, and daily habits.",
    hero: "Make beneficial knowledge visible in everyday life.",
    audience:
      "Individuals seeking a steady, practical path for worship and personal growth.",
    outcomes: [
      "Strengthen purposeful worship",
      "Develop consistent habits",
      "Connect learning with character",
    ],
    includes: [
      "Reflection-led sessions",
      "Habit-building guidance",
      "Practical personal action plans",
    ],
    delivery:
      "Delivered through focused cohorts, workshops, and guided learning plans.",
  },
  {
    slug: "community-engagement",
    label: "Community engagement",
    category: "Community",
    icon: UsersRound,
    shortDescription:
      "Welcoming learning experiences that help communities study, serve, and grow together.",
    hero: "Build stronger communities through shared learning and service.",
    audience:
      "Mosques, community groups, and learners who want meaningful collective programs.",
    outcomes: [
      "Create inclusive learning spaces",
      "Encourage local participation",
      "Turn learning into service",
    ],
    includes: [
      "Community learning circles",
      "Volunteer-led initiatives",
      "Partner-supported educational events",
    ],
    delivery:
      "Programs can be arranged online or in partnership with local organisations.",
  },
  {
    slug: "personal-guidance",
    label: "Personal guidance",
    category: "Guidance",
    icon: HandHeart,
    shortDescription:
      "Private, respectful learning guidance for choosing a path and staying consistent.",
    hero: "A clearer learning path, shaped around your needs.",
    audience:
      "Learners who need help choosing courses, setting goals, or overcoming study barriers.",
    outcomes: [
      "Clarify priorities",
      "Choose the right learning format",
      "Build a realistic study plan",
    ],
    includes: [
      "Confidential needs discussion",
      "Course and pathway recommendations",
      "Practical follow-up plan",
    ],
    delivery: "Guidance is educational in scope and arranged by appointment.",
  },
  {
    slug: "language-support",
    label: "Language support",
    category: "Learning support",
    icon: Languages,
    shortDescription:
      "Language-aware support that helps learners engage with Arabic and Islamic studies confidently.",
    hero: "Reduce language barriers without reducing learning depth.",
    audience:
      "Beginners, multilingual families, and students developing foundational Arabic.",
    outcomes: [
      "Understand key vocabulary",
      "Improve confident participation",
      "Develop stronger foundations",
    ],
    includes: [
      "Arabic reading foundations",
      "Key terminology support",
      "Bilingual explanation where available",
    ],
    delivery:
      "Support options depend on teacher availability and the selected program.",
  },
  {
    slug: "family-focused-services",
    label: "Family-focused learning",
    category: "Family",
    icon: HouseHeart,
    shortDescription:
      "Flexible learning plans that help parents and children grow together with consistency.",
    hero: "Make Islamic learning part of your family rhythm.",
    audience:
      "Parents, children, and households seeking coordinated learning support.",
    outcomes: [
      "Align family learning goals",
      "Create age-appropriate routines",
      "Support parents as learning partners",
    ],
    includes: [
      "Family learning consultations",
      "Parent and child program guidance",
      "Flexible scheduling options",
    ],
    delivery:
      "Available through selected courses, family workshops, and tailored guidance.",
  },
  {
    slug: "youth-programs",
    label: "Youth programs",
    category: "Family",
    icon: HeartHandshake,
    shortDescription:
      "Relevant, supportive programs that help young Muslims learn, belong, and lead with confidence.",
    hero: "Help young Muslims grow with knowledge, identity, and confidence.",
    audience:
      "Young learners and teenagers who need age-aware teaching and positive mentorship.",
    outcomes: [
      "Build confident Muslim identity",
      "Ask difficult questions safely",
      "Develop character and leadership",
    ],
    includes: [
      "Age-group learning circles",
      "Mentor-led discussions",
      "Projects, reflection, and peer learning",
    ],
    delivery:
      "Programs are cohort-based with age ranges and safeguarding expectations stated before enrolment.",
  },
  {
    slug: "islamic-events",
    label: "Islamic events",
    category: "Community",
    icon: CalendarHeart,
    shortDescription:
      "Purposeful workshops and seasonal events led by teachers and community partners.",
    hero: "Gather for learning that is timely, useful, and well organised.",
    audience:
      "Learners, families, and organisations planning focused Islamic learning events.",
    outcomes: [
      "Learn around timely themes",
      "Connect with teachers and peers",
      "Bring structured learning to your community",
    ],
    includes: [
      "Seasonal workshops",
      "Guest teacher sessions",
      "Community and family learning events",
    ],
    delivery:
      "Upcoming dates and registration details are announced through official DarsLearn channels.",
  },
];

export const getServiceBySlug = (slug) =>
  serviceCatalog.find((service) => service.slug === slug);

export const serviceCategories = [
  { name: "Learning support", icon: Globe2 },
  { name: "Guidance", icon: HandHeart },
  { name: "Family", icon: HouseHeart },
  { name: "Community", icon: UsersRound },
];
