import type { Metadata } from "next";
import { Suspense } from "react";
import { TrackView } from "@/components/sections/TrackView";

export const metadata: Metadata = { title: "Track Your Order", description: "Check the status of your SamChael order." };

export default function TrackPage() {
  return (
    <Suspense>
      <TrackView />
    </Suspense>
  );
}
