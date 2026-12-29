"use client";

import { useActionState, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ArrowRight, Check, ChevronDown, CircleCheck, Copy, FileSearch, PenLine, Plus } from "lucide-react";
import type { PqrsLookup as LookupResult, PqrsReceipt } from "@ccraices/shared/pqrs";
import kinds from "@ccraices/shared/pqrs-types.json";
import workflow from "@ccraices/shared/pqrs-workflow.json";
import attachmentLimits from "@ccraices/shared/pqrs-attachments.json";
import { PrivateFilePreview } from "../media/private-file-preview";
import { filePqrs, lookupPqrs, requestPqrsReopening, type Result } from "./actions";

type Option = { value: string; title: string; detail: string; extra: string };
const optionLabel = (item: Option) => item.title + ", " + item.detail + " (" + item.extra + ")";
type OrderOption = { id: string; label: string; products: Option[]; payments: Option[] };
type FormInfo = {
  orders: OrderOption[];
  selectedOrder: string;
  requestKey: string;
  cancellationRequest: boolean;
  historyStatus: "guest" | "unavailable" | "loaded";
};

const date = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" });

const tabs = [
  { id: "radicar", label: "Radicar una PQRS", Icon: PenLine },
  { id: "consultar", label: "Consultar estado", Icon: FileSearch },
] as const;
type Task = typeof tabs[number]["id"];

export function PqrsForms(props: FormInfo) {
  const [key, setKey] = useState(props.requestKey);
  const [task, setTask] = useState<Task>("radicar");
  const [lookup, setLookup] = useState<{ version: number; receipt?: PqrsReceipt }>({ version: 0 });

  useEffect(() => {
    const sync = () => setTask(location.hash === "#consultar" ? "consultar" : "radicar");
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  function activate(id: Task) {
    if (id !== task) {
      window.history.pushState(null, "", "#" + id);
      setTask(id);
    }
    document.getElementById(id)?.focus();
  }

  function navigate(event: KeyboardEvent<HTMLButtonElement>) {
    const { key } = event;
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(key)) return;
    event.preventDefault();
    if (key === "Home" || key === "End") activate(key === "Home" ? "radicar" : "consultar");
    else activate(task === "radicar" ? "consultar" : "radicar");
  }

  return <div className="pqrs">
    <div className="pqrs-tabs" role="tablist" aria-label="Opciones de atención">
      {tabs.map(({ id, label, Icon }) => <button key={id} type="button" role="tab" id={id}
        aria-controls={id + "-panel"} aria-selected={task === id} tabIndex={task === id ? 0 : -1}
        onKeyDown={navigate} onClick={() => activate(id)}>
        <Icon aria-hidden />{label}
      </button>)}
    </div>
    {/* Keep both forms mounted so switching tasks preserves the draft and receipt in memory. */}
    <section className="pqrs-panel" role="tabpanel" id="radicar-panel" aria-labelledby="radicar" hidden={task !== "radicar"}>
      <Filing {...props} requestKey={key} key={key}
        cancellationRequest={key === props.requestKey && props.cancellationRequest}
        startNew={() => {
          setKey(crypto.randomUUID());
          setLookup({ version: 0 });
          activate("radicar");
        }}
        consult={receipt => {
          setLookup(current => ({ version: current.version + 1, receipt }));
          activate("consultar");
        }} />
    </section>
    <section className="pqrs-panel" role="tabpanel" id="consultar-panel" aria-labelledby="consultar" hidden={task !== "consultar"}>
      <PqrsLookup key={lookup.version} receipt={lookup.receipt} />
    </section>
  </div>;
}

function OrderTarget({ order, kind, value, change }: {
  order: OrderOption; kind: string; value: string; change: (value: string) => void;
}) {
  const payment = kind === "payment_issue";
  const product = ["product_report", "warranty", "return"].includes(kind);
  if (!payment && !product) return <label className="pqrs-select">Producto o pago <small>Opcional</small>
    <select value={value} onChange={event => change(event.target.value)}>
      <option value="">Todo el pedido</option>
      <optgroup label="Productos">{order.products.map(item =>
        <option key={item.value} value={item.value}>{optionLabel(item)}</option>)}</optgroup>
      {order.payments.length > 0 && <optgroup label="Pagos">{order.payments.map(item =>
        <option key={item.value} value={item.value}>{optionLabel(item)}</option>)}</optgroup>}
    </select>
    <ChevronDown aria-hidden />
  </label>;

  if (payment && !order.payments.length) return <p className="pqrs-hint" role="status">
    Este pedido aún no tiene intentos de pago registrados. Puedes describir el problema y radicarlo con el pedido.
  </p>;

  const options = payment ? order.payments : order.products;
  return <fieldset className="pqrs-target">
    <legend>{payment ? "Selecciona el intento de pago" : "Selecciona el producto"}</legend>
    <div>{options.map(item => <label key={item.value}>
      <input type="radio" name="target" value={item.value} checked={value === item.value}
        onChange={() => change(item.value)} required />
      <span>{item.title}<small>{item.detail}</small></span>
      <span>{item.extra}</span>
    </label>)}</div>
  </fieldset>;
}

function Filing({ orders, selectedOrder, cancellationRequest, historyStatus, requestKey, startNew, consult }: FormInfo & {
  startNew: () => void;
  consult: (receipt: PqrsReceipt) => void;
}) {
  const [kind, setKind] = useState(cancellationRequest ? "order_issue" : "");
  const [orderId, setOrderId] = useState(selectedOrder);
  const [target, setTarget] = useState("");
  const order = orders.find(item => item.id === orderId);
  const product = order?.products.find(item => item.value === target);
  const payment = order?.payments.find(item => item.value === target);
  const [draft, setDraft] = useState({
    name: "", email: "", subject: cancellationRequest ? "Solicitud de cancelación" : "", description: "", requestedResolution: "",
  });
  const [preview, setPreview] = useState(false);
  const [attachments, setAttachments] = useState<File[]>([]);
  const [attachmentError, setAttachmentError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const [state, action, pending] = useActionState(filePqrs, {});

  useEffect(() => {
    if (preview || state.data || draft.description) heading.current?.focus();
  }, [preview, state.data, draft.description]);

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const read = (name: string) => String(fields.get(name) ?? "").trim();
    setDraft({
      name: read("name"), email: read("email"),
      subject: read("subject"), description: read("description"), requestedResolution: read("requestedResolution"),
    });
    setPreview(true);
  }

  function addAttachments(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    input.value = "";
    if (!files.length) return;
    if (attachments.length + files.length > attachmentLimits.maxFiles) {
      setAttachmentError("Puedes adjuntar hasta dos archivos.");
      return;
    }
    if (files.some(file => !file.size || file.size > attachmentLimits.maxBytes)) {
      setAttachmentError("Selecciona archivos de máximo 2 MB que no estén vacíos.");
      return;
    }
    if (files.some(file => file.name.length > attachmentLimits.maxNameLength
      || !attachmentLimits.extensions.some(extension => file.name.toLowerCase().endsWith(extension)))) {
      setAttachmentError("Elige archivos PDF, JPG o PNG con un nombre de hasta 120 caracteres.");
      return;
    }
    setAttachmentError("");
    setAttachments(current => [...current, ...files]);
  }

  function submit(form: FormData) {
    for (const file of attachments) form.append("attachments", file);
    action(form);
  }

  if (state.data) return <>
    <h2 ref={heading} tabIndex={-1}><CircleCheck aria-hidden />Solicitud radicada</h2>
    <Receipt receipt={state.data} consult={consult} />
    <button className="text-link pqrs-new" type="button" onClick={startNew}>Radicar otra solicitud</button>
  </>;

  return <>
    <h2 ref={heading} tabIndex={-1}>{preview ? "Revisa tu solicitud" : "Cuéntanos qué necesitas"}</h2>
    {preview ? <form action={submit} className="pqrs-form" key="preview">
      <input type="hidden" name="requestKey" value={requestKey} />
      <input type="hidden" name="kind" value={kind} />
      {order && <input type="hidden" name="orderId" value={order.id} />}
      {product && <input type="hidden" name="orderLineId" value={product.value} />}
      {payment && <input type="hidden" name="paymentOutcome" value={payment.value} />}
      {Object.entries(draft).map(([key, value]) => <input type="hidden" name={key} value={value} key={key} />)}
      <dl className="pqrs-preview">
        <dt>Tipo de solicitud</dt><dd>{kinds[kind as keyof typeof kinds]}</dd>
        {order && <><dt>Pedido</dt><dd>{order.label}</dd></>}
        {product && <><dt>Producto</dt><dd>{optionLabel(product)}</dd></>}
        {payment && <><dt>Intento de pago</dt><dd>{optionLabel(payment)}</dd></>}
        <dt>Asunto</dt><dd>{draft.subject}</dd>
        <dt>Descripción</dt><dd>{draft.description}</dd>
        {attachments.length > 0 && <><dt>Adjuntos</dt><dd>
          <ul>{attachments.map((file, index) => <li key={index}><PrivateFilePreview file={file} /></li>)}</ul>
        </dd></>}
        {draft.requestedResolution && <><dt>Solución esperada</dt><dd>{draft.requestedResolution}</dd></>}
        <dt>Contacto</dt><dd>{draft.name}<br />{draft.email}</dd>
      </dl>
      <fieldset className="pqrs-form" disabled={pending}>
        <label className="pqrs-consent">
          <input type="checkbox" name="acceptedDemoConditions" required />
          <span>Acepto que Raíces guarde estos datos para evaluar la demostración. Confirmo que usé datos de prueba y que no incluí información sensible.</span>
        </label>
        {state.error && <p role="alert" className="account-error">{state.error}</p>}
        <div className="pqrs-actions">
          <button type="button" className="btn account-secondary" onClick={() => setPreview(false)}>Editar datos</button>
          <button className="btn primary">{pending ? "Radicando…" : "Radicar solicitud"} <ArrowRight /></button>
        </div>
      </fieldset>
    </form> : <form onSubmit={review} className="pqrs-form" key="draft">
      <label className="pqrs-select">Tipo de solicitud
        <select name="kind" value={kind} onChange={event => { setKind(event.target.value); setTarget(""); }} required>
          <option value="" disabled>Selecciona un motivo</option>
          {Object.entries(kinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <ChevronDown aria-hidden />
      </label>
      {orders.length > 0 && <label className="pqrs-select">Pedido <small>Opcional</small>
        <select name="orderId" value={orderId} onChange={event => { setOrderId(event.target.value); setTarget(""); }}>
          <option value="">{kind === "payment_issue" ? "Elige un pedido para ver sus pagos"
            : ["product_report", "warranty", "return"].includes(kind) ? "Elige un pedido para ver sus productos"
            : "Sin asociar"}</option>
          {orders.map(order => <option key={order.id} value={order.id}>{order.label}</option>)}
        </select>
        <ChevronDown aria-hidden />
      </label>}
      {historyStatus === "unavailable" && <p role="alert" className="account-error">
        No pudimos cargar tus pedidos. Recarga la página para asociar una compra.
      </p>}
      {historyStatus === "loaded" && !orders.length && kind && <p className="pqrs-hint">Aún no tienes pedidos para asociar.</p>}
      {order && kind && <OrderTarget order={order} kind={kind} value={target} change={setTarget} />}
      <label>Asunto<input name="subject" placeholder="Resume tu solicitud en una frase" defaultValue={draft.subject} minLength={4} maxLength={120} required /></label>
      <label>Descripción<textarea name="description" placeholder="Incluye los detalles que nos ayuden a entender tu caso." defaultValue={draft.description} minLength={10} maxLength={2000} rows={4} required /></label>
      <details className="pqrs-resolution" open={!!draft.requestedResolution}>
        <summary><Plus aria-hidden />Añadir una solución esperada <small>Opcional</small></summary>
        <textarea name="requestedResolution" aria-label="Qué esperas que hagamos" defaultValue={draft.requestedResolution} maxLength={400} rows={2} />
      </details>
      <fieldset className="pqrs-attachments">
        <label className="pqrs-upload">Adjuntar archivos
          <input className="sr-only" type="file" multiple accept={attachmentLimits.extensions.join(",")}
            aria-describedby="pqrs-attachment-help" onChange={event => addAttachments(event.currentTarget)} />
        </label>
        <p id="pqrs-attachment-help">Opcional. Hasta dos PDF, JPG o PNG de 2 MB cada uno.</p>
        {attachmentError && <p role="alert" className="account-error">{attachmentError}</p>}
        {attachments.length > 0 && <ul>{attachments.map((file, index) => <li key={index}>
          <PrivateFilePreview file={file} />
          <button type="button" className="text-link" aria-label={"Quitar " + file.name}
            onClick={() => {
              setAttachments(current => current.filter((_, position) => position !== index));
              setAttachmentError("");
            }}>Quitar</button>
        </li>)}</ul>}
      </fieldset>
      <fieldset className="pqrs-contact">
        <legend>Datos de contacto</legend>
        <p>Usa datos ficticios para esta demostración.</p>
        <div className="pqrs-fields">
          <label>Nombre<input name="name" autoComplete="off" defaultValue={draft.name} minLength={2} maxLength={100} required /></label>
          <label>Correo electrónico<input type="email" name="email" autoComplete="off" defaultValue={draft.email} maxLength={254} required /></label>
        </div>
      </fieldset>
      <button className="btn primary">Revisar solicitud <ArrowRight /></button>
    </form>}
  </>;
}

function Receipt({ receipt, consult }: { receipt: PqrsReceipt; consult: (receipt: PqrsReceipt) => void }) {
  const [feedback, setFeedback] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(receipt.reference + "\n" + receipt.privateCode);
      setFeedback("Datos copiados.");
    } catch {
      setFeedback("Selecciona y copia los dos datos de la pantalla.");
    }
  }
  return <>
    <p>Guarda ambos datos. El código privado solo se muestra en este comprobante.</p>
    <dl className="pqrs-credentials">
      <dt>Radicado</dt><dd>{receipt.reference}</dd>
      <dt>Código privado</dt><dd>{receipt.privateCode}</dd>
    </dl>
    <div className="pqrs-actions">
      <button type="button" className="btn account-secondary" onClick={copy}><Copy /> Copiar datos</button>
      <button type="button" className="btn primary" onClick={() => consult(receipt)}>Ir a la consulta <ArrowRight /></button>
    </div>
    <p role="status">{feedback}</p>
  </>;
}

type LookupState = Result<LookupResult> & { reopeningError?: string };

function PqrsLookup({ receipt }: { receipt?: PqrsReceipt }) {
  const [state, action, pending] = useActionState<LookupState, FormData>(async (previous, form) => {
    if (form.get("intent") === "reopen") {
      const result = await requestPqrsReopening(form);
      if (result.error) return { data: previous.data, reopeningError: result.error };
      setReopenKey("");
      setReason("");
      return result;
    }
    const result = await lookupPqrs(previous, form);
    setReopenKey("");
    setReason("");
    setEdited(false);
    return result;
  }, {});
  const [reference, setReference] = useState(receipt?.reference ?? "");
  const [code, setCode] = useState(receipt?.privateCode ?? "");
  const [edited, setEdited] = useState(false);
  const [reopenKey, setReopenKey] = useState("");
  const [reason, setReason] = useState("");
  const feedback = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state.data || state.error) feedback.current?.scrollIntoView({ block: "nearest" });
  }, [state]);

  return <>
    <h2>Estado de tu solicitud</h2>
    <p>{receipt && !edited ? "Completamos los datos con tu comprobante." : "Ingresa los dos datos de tu comprobante."}</p>
    <form action={action}>
      <fieldset className="pqrs-form" disabled={pending}>
        <label>Radicado<input name="reference" autoCapitalize="characters" placeholder="RAD-000001"
          value={reference} onChange={event => { setReference(event.target.value); setEdited(true); }} maxLength={23} required /></label>
        <label>Código privado<input name="privateCode" type="password" autoComplete="off" spellCheck={false}
          value={code} onChange={event => { setCode(event.target.value); setEdited(true); }} maxLength={64} required /></label>
        <button className="btn primary" formNoValidate={!!reopenKey}>
          {pending && !reopenKey ? "Consultando…" : "Consultar estado"} <ArrowRight />
        </button>
      </fieldset>
      {!edited && <div ref={feedback}>
        {state.error && <p role="alert" className="account-error">{state.error}</p>}
        {state.data && <>
          <div className="pqrs-result" role="status">
            <strong><Check aria-hidden />{workflow.status[state.data.status]}</strong>
            <span>{state.data.reference}</span>
            <time dateTime={state.data.createdAt}>{date.format(new Date(state.data.createdAt))}</time>
          </div>
          {!!state.data.responses?.length && <section className="pqrs-responses" aria-labelledby="pqrs-response-title">
            <h3 id="pqrs-response-title">Respuestas de Atención al cliente</h3>
            <ol>{state.data.responses.map(({ publishedAt, text }, index) => <li key={publishedAt + "-" + index}>
              <time dateTime={publishedAt}>{date.format(new Date(publishedAt))}</time>
              <p>{text}</p>
            </li>)}</ol>
          </section>}
          {(state.data.canRequestReopening || !!state.data.reopenRequests?.length) &&
            <section className="pqrs-responses" aria-labelledby="pqrs-reopen-title">
              <h3 id="pqrs-reopen-title">Reapertura</h3>
              {!!state.data.reopenRequests?.length && <ol>{state.data.reopenRequests.map(({ requestedAt, reason, decision }, index) =>
                <li key={requestedAt + "-" + index}>
                  <strong role={decision ? undefined : "status"}>{decision
                    ? (decision.outcome === "reopened" ? "Caso reabierto" : "Reapertura no aprobada")
                    : "Solicitud pendiente de revisión"}</strong>
                  <time className="pqrs-reopen-date" dateTime={requestedAt}>Solicitada el {date.format(new Date(requestedAt))}</time>
                  <p>{reason}</p>
                  {decision && <div className="pqrs-reopen-decision">
                    <time dateTime={decision.decidedAt}>Respuesta del {date.format(new Date(decision.decidedAt))}</time>
                    <p>{decision.response}</p>
                  </div>}
                </li>)}</ol>}
              {state.data.canRequestReopening && !reopenKey && <button type="button" className="btn account-secondary"
                disabled={pending} onClick={() => setReopenKey(crypto.randomUUID())}>Solicitar reapertura</button>}
              {state.data.canRequestReopening && reopenKey && <fieldset className="pqrs-form" disabled={pending}>
                <input type="hidden" name="reopenKey" value={reopenKey} />
                <label>¿Qué quedó sin resolver?
                  <textarea name="reason" rows={4} minLength={10} maxLength={2000} required
                    value={reason} onChange={event => setReason(event.target.value)} />
                </label>
                {state.reopeningError && <p role="alert" className="account-error">{state.reopeningError}</p>}
                <div className="pqrs-actions">
                  <button name="intent" value="reopen" className="btn primary">
                    {pending ? "Enviando…" : "Enviar solicitud"}
                  </button>
                  <button type="button" className="btn account-secondary"
                    onClick={() => { setReopenKey(""); setReason(""); }}>Cancelar</button>
                </div>
              </fieldset>}
            </section>}
        </>}
      </div>}
    </form>
  </>;
}
