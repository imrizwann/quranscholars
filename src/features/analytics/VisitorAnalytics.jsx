import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { startVisitorAnalytics } from "./visitor-analytics.js";

export default function VisitorAnalytics() {
  const { pathname } = useLocation();
  useEffect(() => {
    startVisitorAnalytics(pathname);
  }, [pathname]);
  return null;
}
