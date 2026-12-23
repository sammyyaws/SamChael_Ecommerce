"use client";

import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

/** Renders page content written in Markdown in the dashboard. Raw HTML is not rendered. */
export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn("flex max-w-prose flex-col gap-gutter-md text-body-lg text-on-surface", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => <h2 className="mt-gutter-md font-display text-headline-md">{children}</h2>,
          h2: ({ children }) => <h2 className="mt-gutter-md font-display text-headline-sm">{children}</h2>,
          h3: ({ children }) => <h3 className="mt-gutter-sm text-title-lg">{children}</h3>,
          p: ({ children }) => <p className="text-pretty">{children}</p>,
          ul: ({ children }) => <ul className="flex list-disc flex-col gap-1 pl-gutter-lg">{children}</ul>,
          ol: ({ children }) => <ol className="flex list-decimal flex-col gap-1 pl-gutter-lg">{children}</ol>,
          a: ({ href = "", children }) =>
            href.startsWith("/") ? (
              <Link href={href} className="text-secondary underline underline-offset-4">
                {children}
              </Link>
            ) : (
              <a href={href} className="text-secondary underline underline-offset-4" target="_blank" rel="noreferrer">
                {children}
              </a>
            ),
          strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
          blockquote: ({ children }) => <blockquote className="border-l-2 border-secondary pl-gutter-md text-on-surface-variant">{children}</blockquote>,
          hr: () => <hr className="border-outline-variant" />,
          table: ({ children }) => (
            <div className="overflow-x-auto rounded-sm border border-outline-variant">
              <table className="w-full border-collapse text-body-md">{children}</table>
            </div>
          ),
          th: ({ children }) => <th className="bg-surface-container-low px-3 py-2 text-left text-label-md">{children}</th>,
          td: ({ children }) => <td className="border-t border-outline-variant px-3 py-2">{children}</td>,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
