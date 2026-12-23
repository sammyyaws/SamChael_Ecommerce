"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { MdSearch } from "react-icons/md";
import { Input } from "@/components/forms/primitives";
import { ProductGrid } from "@/components/product";
import { Button, Container, EmptyState, SectionHeader } from "@/components/ui";
import { useProducts } from "@/hooks/useCatalog";

export function SearchView() {
  const params = useSearchParams();
  const router = useRouter();
  const q = params.get("q")?.trim() ?? "";
  const [text, setText] = useState(q);
  const { data, isLoading } = useProducts({ q, pageSize: 48 });
  return (
    <Container className="flex flex-col gap-gutter-xl py-section">
      <SectionHeader as="h1" title={q ? `Results for “${q}”` : "Search"} description={q && data ? `${data.count} ${data.count === 1 ? "piece" : "pieces"} found` : undefined} />
      <form
        role="search"
        className="flex max-w-xl gap-gutter-xs"
        onSubmit={(e) => {
          e.preventDefault();
          router.push(`/search?q=${encodeURIComponent(text.trim())}`);
        }}
      >
        <Input type="search" aria-label="Search the store" placeholder="Search wigs, earrings, bags…" value={text} onChange={(e) => setText(e.target.value)} leftIcon={<MdSearch />} className="flex-1" />
        <Button type="submit">Search</Button>
      </form>
      {q && (
        <ProductGrid
          products={data?.results}
          loading={isLoading}
          empty={<EmptyState title="No matches" description="Try a shorter word, or browse a collection." action={<Button href="/collections/wigs">Browse wigs</Button>} />}
        />
      )}
    </Container>
  );
}
