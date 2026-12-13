import Link from "next/link";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

export function Logo({ className, href = "/", inverted }: { className?: string; href?: string | null; inverted?: boolean }) {
  const classes = cn(
    "font-display text-headline-sm tracking-tight md:text-headline-md",
    inverted ? "text-on-primary" : "text-on-surface",
    className,
  );
  if (href === null) return <span className={classes}>{siteConfig.wordmark}</span>;
  return (
    <Link href={href} className={classes} aria-label={`${siteConfig.name} home`}>
      {siteConfig.wordmark}
    </Link>
  );
}
