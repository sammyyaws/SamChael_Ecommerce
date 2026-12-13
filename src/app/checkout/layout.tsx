import { MdLock } from "react-icons/md";
import { MinimalHeader } from "@/components/layout";

export default function CheckoutLayout({ children }: LayoutProps<"/checkout">) {
  return (
    <>
      <MinimalHeader
        backLabel="Continue Shopping"
        right={
          <span className="inline-flex items-center gap-gutter-xs text-on-surface-variant">
            <MdLock className="text-title-md text-success" aria-hidden />
            <span className="hidden text-label-md sm:inline">Encrypted Checkout</span>
          </span>
        }
      />
      <main className="flex-1">{children}</main>
    </>
  );
}
