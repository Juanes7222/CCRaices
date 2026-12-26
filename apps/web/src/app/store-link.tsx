"use client";

import Link, { useLinkStatus } from "next/link";
import { useEffect, ViewTransition, type ComponentProps, type ReactNode } from "react";

type StoreLinkProps = ComponentProps<typeof Link> & { back?: boolean; photoSku?: string };

function LinkStatus() {
  const { pending } = useLinkStatus();
  return pending ? <span className="sr-only" role="status" data-navigation-pending="">Cargando página</span> : null;
}

export function StoreLink({ children, back = false, photoSku, ...props }: StoreLinkProps) {
  const types = [back ? "store-back" : "store-forward"];
  if (photoSku) types.push("photo-" + photoSku);
  return <Link {...props} transitionTypes={types}>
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
    window.addEventListener("keydown", keyboard, true);
    window.addEventListener("pointerdown", pointer, true);
    window.addEventListener("wheel", pointer, { passive: true });
    return () => {
      window.removeEventListener("keydown", keyboard, true);
      window.removeEventListener("pointerdown", pointer, true);
      window.removeEventListener("wheel", pointer);
      pointer();
    };
  }, []);
  return null;
}
