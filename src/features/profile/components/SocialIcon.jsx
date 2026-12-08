import { Globe } from "lucide-react";
import {
  FaFacebook,
  FaGithub,
  FaInstagram,
  FaLinkedin,
  FaTelegram,
  FaTiktok,
  FaWhatsapp,
  FaXTwitter,
  FaYoutube,
} from "react-icons/fa6";

// Brand marks from Font Awesome Free (react-icons); the website link uses a neutral globe.
const icons = {
  website: Globe,
  youtube: FaYoutube,
  instagram: FaInstagram,
  facebook: FaFacebook,
  linkedin: FaLinkedin,
  x: FaXTwitter,
  tiktok: FaTiktok,
  telegram: FaTelegram,
  whatsapp: FaWhatsapp,
  github: FaGithub,
};

export default function SocialIcon({ platform, size = 16 }) {
  const Icon = icons[platform] || Globe;
  return <Icon size={size} aria-hidden="true" focusable="false" />;
}
