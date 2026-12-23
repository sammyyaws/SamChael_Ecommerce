import Link from "next/link";
import type { ReactNode } from "react";
import { MdArrowBack } from "react-icons/md";
import { Container } from "@/components/ui";
import { siteConfig } from "@/config/site";
import { Logo } from "./Logo";
import { NewsletterForm } from "./NewsletterForm";

export function AnnouncementBar({ message = siteConfig.announcement }: { message?: ReactNode }) {
  return (
    <div className="bg-primary px-gutter-md py-2 text-center text-on-primary">
      <p className="text-label-md tracking-wide">{message}</p>
    </div>
  );
}

/** Header for focused flows (checkout, auth): back link, logo, optional right slot. */
export function MinimalHeader({
  backHref = "/",
  backLabel = "Back to Storefront",
  right,
}: {
  backHref?: string;
  backLabel?: string;
  right?: ReactNode;
}) {
  return (
    <header className="border-b border-outline-variant bg-surface-container-lowest">
      <Container className="grid h-16 grid-cols-3 items-center md:h-20">
        <Link
          href={backHref}
          className="inline-flex items-center gap-gutter-xs text-label-md text-on-surface transition-colors hover:text-secondary"
        >
          <MdArrowBack className="text-title-md" aria-hidden />
          <span className="hidden sm:inline">{backLabel}</span>
        </Link>
        <Logo className="justify-self-center" />
        <div className="justify-self-end">{right}</div>
      </Container>
    </header>
  );
}

export function SiteFooter() {
  const { footer, description } = siteConfig;
  return (
    <footer className="border-t border-primary-container bg-primary py-section text-on-primary">
      <Container className="grid grid-cols-1 gap-gutter-xl sm:grid-cols-2 lg:grid-cols-12">
        <div className="flex flex-col gap-gutter-md lg:col-span-4">
          <Logo inverted />
          <p className="max-w-xs text-body-sm text-on-primary-container">{description}</p>
        </div>
        {footer.columns.map((col, i) => (
          <div key={col.title} className={`flex flex-col gap-gutter-sm ${i === 0 ? "lg:col-span-2" : "lg:col-span-3"}`}>
            <h3 className="text-label-md uppercase tracking-wider">{col.title}</h3>
            {col.links.map((l) => (
              <Link key={l.href} href={l.href} className="text-body-sm text-on-primary-container hover:text-on-primary">
                {l.label}
              </Link>
            ))}
          </div>
        ))}
        <div className="flex flex-col gap-gutter-sm lg:col-span-3">
          <h3 className="text-label-md uppercase tracking-wider">{footer.newsletter.title}</h3>
          <p className="text-body-sm text-on-primary-container">{footer.newsletter.description}</p>
          <NewsletterForm />
        </div>
      </Container>
      <Container className="mt-section flex flex-col gap-gutter-sm text-body-sm text-on-primary-container sm:flex-row sm:justify-between">
        <span>© {siteConfig.name}. All rights reserved.</span>
        <nav aria-label="Legal" className="flex gap-gutter-md">
          <Link href="/pages/about" className="hover:text-on-primary">
            About
          </Link>
          <Link href="/pages/privacy" className="hover:text-on-primary">
            Privacy
          </Link>
          <Link href="/pages/terms" className="hover:text-on-primary">
            Terms
          </Link>
        </nav>
      </Container>
    </footer>
  );
}
