import type { Metadata } from "next";
import { Suspense } from "react";
import { SupportDetailView } from "@/components/admin/support";
import { Skeleton } from "@/components/ui";

export const instant = false;
export const metadata: Metadata = { title: "Support request" };

async function View({ params }: { params: PageProps<"/admin/support/[reference]">["params"] }) {
  const { reference } = await params;
  return <SupportDetailView reference={reference} />;
}

export default function SupportRequestPage({ params }: PageProps<"/admin/support/[reference]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <View params={params} />
    </Suspense>
  );
}
