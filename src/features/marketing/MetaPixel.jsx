import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useSelector } from "react-redux";
import { useGetAdTrackingQuery } from "@/services/api/marketingApi.js";
import {
  ensureRegion,
  isTrackablePath,
  rememberAdSource,
  sendCourseView,
  setPixel,
  trackPageView,
} from "./ad-tracking.js";

// Loads the Meta Pixel only when the API allows it (admin switch on, a country
// outside the EU/EEA/UK/Switzerland, not opted out) and only on public pages.
// Sends a PageView on every public route change, as this is a single-page app.
export default function MetaPixel() {
  const { pathname } = useLocation();
  const userId = useSelector((state) => state.user?.user?._id) || "guest";
  const trackable = isTrackablePath(pathname);
  const [regionReady, setRegionReady] = useState(false);

  useEffect(() => {
    if (!trackable || regionReady) return;
    let current = true;
    ensureRegion().finally(() => {
      if (current) setRegionReady(true);
    });
    return () => {
      current = false;
    };
  }, [trackable, regionReady]);

  const { currentData } = useGetAdTrackingQuery(userId, {
    skip: !regionReady,
  });
  const pixelId = currentData?.enabled ? currentData.pixelId : null;

  useEffect(() => {
    setPixel(pixelId);
    if (pixelId) rememberAdSource();
  }, [pixelId]);

  // One PageView per page, even when the decision is re-checked after login.
  const lastPage = useRef(null);
  useEffect(() => {
    if (!pixelId || !trackable || lastPage.current === pathname) return;
    lastPage.current = pathname;
    trackPageView();
  }, [pixelId, trackable, pathname]);
  // A course that loaded before this decision is reported now. After a login the
  // decision is re-checked, and a view already sent is not repeated.
  useEffect(() => {
    if (pixelId && trackable) sendCourseView();
  }, [pixelId, trackable]);
  useEffect(() => {
    if (!trackable) lastPage.current = null;
  }, [trackable]);

  return null;
}
