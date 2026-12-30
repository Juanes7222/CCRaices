"use client";

import Image from "next/image";
import { ArrowRight, Check, MapPin, Pencil, Plus, Star, Trash2, Waves, X } from "lucide-react";
import { useLayoutEffect, useRef, useState, useTransition, type SubmitEvent } from "react";
import type { DeliveryAddress, SavedCustomerAddress } from "@ccraices/shared/customers";
import { manageAccountAddress, saveAccountAddress } from "../address-actions";
import { deliveryLocality, emptyAddress } from "../delivery-address";
import { DeliveryAddressFields } from "../delivery-address-fields";
import { RootMark } from "../root-mark";
import styles from "./address-book.module.css";

type View = { kind: "list" | "add" } | { kind: "edit" | "remove"; address: SavedCustomerAddress };
const titles = { list: "Mis direcciones", add: "Nueva dirección", edit: "Editar dirección", remove: "¿Eliminar dirección?" };

function Destination({ address }: { address: SavedCustomerAddress }) {
  return <div className={styles.destination}>
    <MapPin aria-hidden />
    <div>
      <strong>{address.addressLine}</strong>
      {address.addressDetails && <span>{address.addressDetails}</span>}
      <span>{deliveryLocality(address)}</span>
    </div>
  </div>;
}

function AddressEditor({ address }: { address?: SavedCustomerAddress }) {
  const [draft, setDraft] = useState<DeliveryAddress>(address ?? emptyAddress);
  return <>
    {address && <input type="hidden" name="id" value={address.id} />}
    <DeliveryAddressFields value={draft} onChange={setDraft} />
    <small>Usa una dirección ficticia para las compras de prueba.</small>
  </>;
}

export function AddressBook({ addresses }: { addresses: SavedCustomerAddress[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [view, setView] = useState<View>({ kind: "list" });
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const primary = addresses.find(address => address.isDefault);
  const removing = view.kind === "remove";

  function show(next: View, button?: HTMLButtonElement) {
    if (next.kind !== "list") trigger.current = button ?? null;
    setNotice("");
    setError("");
    setView(next);
  }

  useLayoutEffect(() => {
    if (!dialog.current?.open) return;
    const previous = trigger.current;
    if (view.kind === "list" && previous?.isConnected && !previous.disabled) {
      previous.focus();
      trigger.current = null;
    } else {
      dialog.current.scrollTop = 0;
      heading.current?.focus({ preventScroll: true });
    }
  }, [view]);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    const editing = view.kind === "edit" || view.kind === "add";
    setNotice("");
    setError("");
    startTransition(async () => {
      try {
        const result = editing ? await saveAccountAddress(form) : await manageAccountAddress(form);
        if (result.error) {
          setError(result.error);
          return;
        }
        const messages = {
          add: "Dirección agregada.", edit: "Dirección actualizada.",
          remove: "Dirección eliminada.", list: "Dirección predeterminada actualizada.",
        };
        trigger.current = null;
        setNotice(messages[view.kind]);
        setView({ kind: "list" });
      } catch {
        setError("No pudimos actualizar tus direcciones. Inténtalo de nuevo.");
      }
    });
  }

  return <>
    <button className={styles.preview} aria-haspopup="dialog" onClick={() => {
      trigger.current = null;
      show({ kind: "list" });
      dialog.current?.showModal();
    }}>
      <span className={styles.previewTitle}>Direcciones guardadas</span>
      <span className={styles.previewLine}>{primary ? primary.addressLine + " · " + deliveryLocality(primary)
        : "Aún no tienes direcciones."}</span>
      <span className={styles.previewLink}>Gestionar direcciones <ArrowRight aria-hidden /></span>
      <span className={styles.stamp} aria-hidden><RootMark /><Waves /></span>
    </button>
    <dialog ref={dialog} className={styles.book} aria-labelledby="address-heading"
      closedby={pending ? "none" : view.kind === "list" ? "any" : "closerequest"}
      onCancel={event => {
        if (pending || view.kind !== "list") event.preventDefault();
        if (!pending && view.kind !== "list") show({ kind: "list" });
      }}>
      <div className={styles.header}>
        <h2 id="address-heading" ref={heading} tabIndex={-1}>{titles[view.kind]}</h2>
        <button className="circle" type="button" aria-label="Cerrar direcciones" disabled={pending}
          onClick={() => dialog.current?.close()}><X /></button>
      </div>
      <div hidden={view.kind !== "list"}>
        {notice && <p role="status" className={styles.notice}><Check aria-hidden />{notice}</p>}
        {error && <p role="alert">{error}</p>}
        {addresses.length === 0 ? <div className={styles.empty}>
          <Image src="/imagenes/paquete-del-taller.svg" alt="" width={188} height={98} unoptimized />
          <h3>¿Dónde recibes tus pedidos?</h3>
          <p>La primera dirección que guardes se usará como predeterminada al comprar.</p>
        </div> : <ul className={styles.list}>
          {addresses.map(address => {
            const description = [address.addressLine, address.addressDetails, deliveryLocality(address)].filter(Boolean).join(" · ");
            return <li key={address.id} className={address.isDefault ? styles.preferred : undefined}>
              <Destination address={address} />
              <div className={styles.actions}>
                {address.isDefault ? <span className={styles.selected}><Check aria-hidden />Predeterminada</span> :
                  <form onSubmit={submit}>
                    <input type="hidden" name="id" value={address.id} />
                    <input type="hidden" name="operation" value="default" />
                    <button type="submit" disabled={pending} aria-label={`Usar como predeterminada ${description}`}>
                      <Star aria-hidden />Usar como predeterminada
                    </button>
                  </form>}
                <button type="button" disabled={pending} aria-label={`Editar dirección ${description}`}
                  onClick={event => show({ kind: "edit", address }, event.currentTarget)}><Pencil aria-hidden />Editar</button>
                <button type="button" disabled={pending} aria-label={`Eliminar dirección ${description}`}
                  title="Eliminar dirección" onClick={event => show({ kind: "remove", address }, event.currentTarget)}>
                  <Trash2 aria-hidden />
                </button>
              </div>
            </li>;
          })}
        </ul>}
        <div className={styles.footer}>
          <button type="button" className="btn primary" disabled={pending}
            onClick={event => show({ kind: "add" }, event.currentTarget)}><Plus aria-hidden />Agregar dirección</button>
        </div>
      </div>
      {view.kind !== "list" && <form onSubmit={submit} aria-label={view.kind === "add" ? "Agregar dirección" : titles[view.kind]}>
        <fieldset className="account-fields" disabled={pending}>
          {view.kind === "remove" ? <>
            <input type="hidden" name="id" value={view.address.id} />
            <input type="hidden" name="operation" value="remove" />
            <Destination address={view.address} />
            <p>Se quitará de tu cuenta. Los pedidos ya confirmados conservarán su dirección de entrega.</p>
          </> : <AddressEditor address={view.kind === "edit" ? view.address : undefined} />}
          {error && <p role="alert">{error}</p>}
        </fieldset>
        <div className={styles.footer}>
          <button className="btn" type="button" disabled={pending} onClick={() => show({ kind: "list" })}>Cancelar</button>
          <button className={removing ? "btn " + styles.danger : "btn primary"} type="submit" disabled={pending}>
            {removing ? (pending ? "Eliminando…" : "Eliminar") : (pending ? "Guardando…" : "Guardar dirección")}
          </button>
        </div>
      </form>}
    </dialog>
  </>;
}
