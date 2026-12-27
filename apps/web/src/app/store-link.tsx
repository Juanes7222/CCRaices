"use client";

import Link, { useLinkStatus } from "next/link";
import { useEffect, ViewTransition, type ComponentProps, type ReactNode } from "react";

type StoreLinkProps = ComponentProps<typeof Link> & { back?: boolean; photoSku?: string; filter?: boolean };

function LinkStatus() {
  const { pending } = useLinkStatus();
  return pending ? <span className="sr-only" role="status" data-navigation-pending="">Cargando página</span> : null;
}

export function StoreLink({ children, back = false, photoSku, filter = false, onNavigate, ...props }: StoreLinkProps) {
  const types = [filter ? "list-filter" : back ? "store-back" : "store-forward"];
  if (photoSku) types.push("photo-" + photoSku);
  return <Link {...props} transitionTypes={types} onNavigate={event => {
    if (!filter) document.documentElement.dataset.routeDirection = back ? "back" : "forward";
    onNavigate?.(event);
  }}>
    {children}
    <LinkStatus />
  </Link>;
}

export function ProductPhotoTransition({ sku, children }: { sku: string; children: ReactNode }) {
  const name = "photo-" + sku;
  return <ViewTransition name={name} default="none" share={{ [name]: "product-photo", default: "none" }}>
    {children}
  </ViewTransition>;
}

export function NavigationInput() {
  useEffect(() => {
    const root = document.documentElement;
    const keyboard = () => { root.dataset.keyboard = ""; };
    const pointer = () => { delete root.dataset.keyboard; };
    const resetDirection = () => { delete root.dataset.routeDirection; };
    window.addEventListener("popstate", resetDirection);
    window.addEventListener("keydown", keyboard, true);
    window.addEventListener("pointerdown", pointer, true);
    window.addEventListener("wheel", pointer, { passive: true });
    return () => {
      window.removeEventListener("popstate", resetDirection);
      window.removeEventListener("keydown", keyboard, true);
      window.removeEventListener("pointerdown", pointer, true);
      window.removeEventListener("wheel", pointer);
      pointer();
    };
  }, []);
  return null;
}
