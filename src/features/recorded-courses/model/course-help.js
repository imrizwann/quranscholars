import { contactDetails } from "@/data/contactDetails.js";

// Our WhatsApp chat, with a first message that names the course.
export function whatsappHelpLink(course) {
  const text = `Assalamu Alaikum, I have a question about the course "${course.title}".`;
  return `${contactDetails.whatsappHref}?text=${encodeURIComponent(text)}`;
}
