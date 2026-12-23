"use client";

import Link from "next/link";
import { siteConfig } from "@/config/site";
import { useHomeContent } from "@/hooks/useContent";
import { USE_MOCKS } from "@/lib/api";
import { AnnouncementBar } from "./chrome";

/** The announcement bar, from Website Content in the dashboard. Hidden when there's no live announcement. */
export function LiveAnnouncementBar() {
  const { data, isLoading } = useHomeContent();
  if (USE_MOCKS) return <AnnouncementBar message={siteConfig.announcement} />;
  const first = data?.announcements[0];
  if (isLoading) return <div className="h-9 bg-primary" aria-hidden />;
  if (!first) return null;
  return (
    <AnnouncementBar
      message={
        first.link ? (
          <Link href={first.link} className="hover:underline">
            {first.message}
          </Link>
        ) : (
          first.message
        )
      }
    />
  );
}
