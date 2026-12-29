import type { CaseNotification, InternalNotifications } from "@ccraices/shared/internal-notifications";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { panelRequest } from "../../api";
import { casePath, deadlineTime, sourceLabels } from "../central/filters";
import { MarkRead } from "./notices-client";
import s from "./notifications.module.css";

export const metadata = { title: "Notificaciones internas" };

const noticeLabels = {
  assigned: "Te asignaron un expediente",
  escalated: "Escalaron un expediente a tu cargo",
  due_soon: "Un expediente a tu cargo está por vencer",
} satisfies Record<CaseNotification["kind"], string>;

function noticeDate(value: string) {
  return <time dateTime={value}>{deadlineTime.format(new Date(value))}</time>;
}

export default async function Notifications({ searchParams }: { searchParams: Promise<{ pagina?: string | string[] }> }) {
  const { pagina } = await searchParams;
  const page = typeof pagina === "string" && /^[1-9]\d{0,3}$/.test(pagina) ? Number(pagina) : 1;
  const result = await panelRequest<InternalNotifications>("/notifications?page=" + page);
  if ("error" in result) return <><h1>Notificaciones</h1><p role="alert">{result.error}</p></>;
  const { entries, hasMore } = result.data;
  return <>
    <header className="page-heading"><h1>Notificaciones</h1></header>
    <section className="sheet" aria-label="Avisos de expedientes">
      {entries.length ? <ul className={s.entries}>
        {entries.map(entry => <li key={entry.id} className={s.entry} data-unread={!entry.readAt}>
          <div>
            <p className={s.kind}>{noticeLabels[entry.kind]}{!entry.readAt && <span className={s.unread}>Sin leer</span>}</p>
            <Link href={casePath(entry.source, entry.caseId)} className={s.caseLink} prefetch={false}>{entry.subject}</Link>
            <p className={s.details}>{sourceLabels[entry.source]} · {entry.reference} · {noticeDate(entry.createdAt)}</p>
            {entry.dueAt && <p className={s.details}>Vence {noticeDate(entry.dueAt)}</p>}
          </div>
          {!entry.readAt && <MarkRead id={entry.id} />}
        </li>)}
      </ul> : <p className={s.empty}>No hay notificaciones en esta página.</p>}
      {(page > 1 || hasMore) && <nav className="pagination" aria-label="Páginas de notificaciones">
        {page > 1 && <Link href={page === 2 ? "/notificaciones" : `/notificaciones?pagina=${page - 1}`}><ChevronLeft aria-hidden />Anterior</Link>}
        <span>Página {page}</span>
        {hasMore && page < 9999 && <Link href={`/notificaciones?pagina=${page + 1}`}>Siguiente<ChevronRight aria-hidden /></Link>}
      </nav>}
    </section>
  </>;
}
