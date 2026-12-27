"use client";

import { usePathname, useRouter } from "next/navigation";
import { ViewTransition, useOptimistic, useTransition, type ReactNode } from "react";

const navigation = { "store-forward": "page-forward", "store-back": "page-back", default: "none" };
const filtering = { "list-filter": "list-fade", default: "none" };

export function PageMotion({ route, children }: { route: string; children: ReactNode }) {
  return <ViewTransition key={route} default="none" enter={navigation} exit={navigation}>
    {children}
  </ViewTransition>;
}

export function WorkspaceMotion({ view, className, children }: { view?: string; className: string; children: ReactNode }) {
  const pathname = usePathname();
  return <PageMotion route={pathname + "#" + (view ?? "")}>
    <section className={className} data-workspace-content>{children}</section>
  </PageMotion>;
}

export function useListFilter(value: string) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [selection, setSelection] = useOptimistic(value);

  function navigate(href: string, next: string) {
    startTransition(() => {
      setSelection(next);
      router.push(href, { scroll: false, transitionTypes: ["list-filter"] });
    });
  }

  return { pending, selection, navigate };
}

export function FilteredResults({ selection, children }: { selection: string; children: ReactNode }) {
  return <ViewTransition key={selection} default="none" enter={filtering} exit={filtering}>
    <div data-filtered-results>{children}</div>
  </ViewTransition>;
}
