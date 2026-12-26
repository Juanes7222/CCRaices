"use client";

import { useState } from "react";
import type { CustomerProfile } from "@ccraices/shared/customers";
import { Download, Save } from "lucide-react";
import { loadCustomerCart, saveCustomerCart } from "./account-actions";
import { StoreLink } from "./store-link";
import { restoreCart, type CartLine, type Product } from "../data/market";

export function SavedCart({ customer, lines, products, setLines, onNavigate }: {
  customer?: CustomerProfile; lines: CartLine[]; products: Product[];
  setLines: (lines: CartLine[]) => void; onNavigate: () => void;
}) {
  const [pending, setPending] = useState<"save" | "load">();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [candidate, setCandidate] = useState<CartLine[]>();

  if (!customer) return <StoreLink className="btn text-link save-cart-entry"
    href="/mi-cuenta?siguiente=carrito" onNavigate={onNavigate}>
    <Save /> Guardar en mi cuenta
  </StoreLink>;

  async function perform(operation: "save" | "load") {
    setPending(operation);
    setMessage("");
    setError("");
    setCandidate(undefined);
    try {
      const result = operation === "save" ? await saveCustomerCart(lines) : await loadCustomerCart();
      if ("error" in result) {
        setError(result.error);
      } else if (operation === "save") {
        setMessage("El carrito quedó guardado en tu cuenta.");
      } else if (!result.data.updatedAt) {
        setMessage("Aún no hay un carrito guardado.");
      } else {
        const restored = restoreCart(result.data.lines, products);
        if (result.data.lines.length > 0 && restored.length === 0) {
          setMessage("Los productos guardados ya no están disponibles.");
        } else if (lines.length) {
          setCandidate(restored);
        } else {
          setLines(restored);
          showRestored();
        }
      }
    } catch {
      setError("El carrito guardado no está disponible. Inténtalo de nuevo.");
    } finally {
      setPending(undefined);
    }
  }

  function showRestored() {
    setMessage("Carrito recuperado con las existencias actuales.");
    setCandidate(undefined);
  }

  return <section className="saved-cart" aria-label="Carrito de mi cuenta">
    <div>
      <button className="btn account-secondary" disabled={!!pending || lines.length === 0}
        onClick={() => perform("save")}><Save />{pending === "save" ? "Guardando…" : "Guardar carrito"}</button>
      <button className="btn account-secondary" disabled={!!pending}
        onClick={() => perform("load")}><Download />{pending === "load" ? "Cargando…" : "Recuperar guardado"}</button>
    </div>
    {candidate && <div className="saved-cart-choice">
      <p>Al recuperar el carrito guardado, se reemplazará el actual.</p>
      <button className="btn primary" onClick={() => { setLines(candidate); showRestored(); }}>Reemplazar carrito</button>
      <button className="btn text-link" onClick={() => setCandidate(undefined)}>Conservar carrito actual</button>
    </div>}
    {message && <small role="status">{message}</small>}
    {error && <small className="account-error" role="alert">{error}</small>}
  </section>;
}
