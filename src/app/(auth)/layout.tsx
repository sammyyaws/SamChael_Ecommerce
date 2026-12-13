import Link from "next/link";
import { MinimalHeader } from "@/components/layout";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <MinimalHeader
        right={
          <Link href="/track" className="text-label-md text-on-surface-variant hover:text-primary">
            Track Order
          </Link>
        }
      />
      <main className="flex flex-1 items-center justify-center px-gutter-md py-section md:px-gutter-xl">{children}</main>
    </>
  );
}
