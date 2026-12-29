"use client";

import type { InternalNotificationCount } from "@ccraices/shared/internal-notifications";
import { Bell } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { markNotificationRead } from "./actions";
import s from "./notifications.module.css";

const notificationsPath = "/notificaciones";
const notificationsChanged = "raices:notifications-changed";

export function NotificationLink() {
  const pathname = usePathname();
  const router = useRouter();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    let request: AbortController | undefined;
    async function load(refreshFeed = false) {
      if (document.visibilityState !== "visible") return;
      request?.abort();
      const controller = new AbortController();
      request = controller;
      try {
        const result = await fetch("/api/notificaciones/count", { cache: "no-store", signal: controller.signal });
        const count = result.ok ? (await result.json() as InternalNotificationCount).unread : 0;
        if (controller.signal.aborted) return;
        setUnread(count);
        if (refreshFeed && pathname === notificationsPath) router.refresh();
      } catch {
        if (!controller.signal.aborted) setUnread(0);
      }
    }
    const refresh = () => void load(true);
    const updateCount = () => void load();
    void load();
    const timer = window.setInterval(refresh, 30_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener(notificationsChanged, updateCount);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener(notificationsChanged, updateCount);
      request?.abort();
    };
  }, [pathname, router]);

  return <Link href={notificationsPath} aria-current={pathname === notificationsPath ? "page" : undefined} prefetch={false}>
    <Bell aria-hidden />Notificaciones
    {unread > 0 && <span className={s.counter}>
      <span aria-hidden>{unread > 99 ? "99+" : unread}</span>
      <span className="sr-only">{unread === 1 ? "1 sin leer" : `${unread} sin leer`}</span>
    </span>}
  </Link>;
}

export function MarkRead({ id }: { id: string }) {
  const [state, submit, pending] = useActionState(async () => {
    const result = await markNotificationRead(id);
    if (!result.error) window.dispatchEvent(new Event(notificationsChanged));
    return result;
  }, {});
  return <form action={submit} className={s.readAction}>
    <button className="return" disabled={pending}>{pending ? "Guardando…" : "Marcar como leída"}</button>
    {state.error && <p role="alert">{state.error}</p>}
  </form>;
}
