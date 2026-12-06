"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { recordNavigation } from "@/lib/navigation";

/** Tracks the previous in-app route so subpage back links can adapt without touching URLs. */
export default function NavigationTracker() {
  const pathname = usePathname();

  useEffect(() => {
    if (pathname) {
      recordNavigation(pathname);
    }
  }, [pathname]);

  return null;
}
