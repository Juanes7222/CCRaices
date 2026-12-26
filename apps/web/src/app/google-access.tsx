"use client";

import dynamic from "next/dynamic";

const GoogleButton = dynamic(() => import("./google-button").then(module => module.GoogleButton), {
  ssr: false,
  loading: () => <button className="btn account-secondary google-button" type="button" disabled>Preparando acceso con Google…</button>,
});

export function GoogleAccess({ next = "cuenta", link = false }: { next?: string; link?: boolean }) {
  return <GoogleButton next={next} link={link} />;
}
