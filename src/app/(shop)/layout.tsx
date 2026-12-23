import { SiteFooter, SiteHeader } from "@/components/layout";
import { LiveAnnouncementBar } from "@/components/layout/LiveAnnouncementBar";

export default function ShopLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <LiveAnnouncementBar />
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </>
  );
}
