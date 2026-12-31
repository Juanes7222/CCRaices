"use client";

import type { SupplierOrderDetail } from "@ccraices/shared/orders";
import limits from "@ccraices/shared/supplier-documents.json";
import { useActionState, useState } from "react";
import { money } from "../../../data/market";
import styles from "../supplier.module.css";
import { saveShipmentRecords } from "./actions";

const accept = limits.extensions.join(",");

export function ShipmentRecords({ id, records }: { id: string; records: SupplierOrderDetail["shipmentRecords"] }) {
  const [result, action, pending] = useActionState(saveShipmentRecords.bind(null, id), {});
  const [amount, setAmount] = useState("");
  const { actualCostCop, carrierReceipt, deliveryEvidence } = records;
  const documents = [
    { field: "receipt", label: "Comprobante de la transportadora", kind: "carrier_receipt", file: carrierReceipt },
    { field: "evidence", label: "Evidencia de entrega", kind: "delivery_evidence", file: deliveryEvidence },
  ] as const;
  const savedFiles = documents.filter(document => document.file);
  const missingFiles = documents.filter(document => !document.file);
  return <section className={styles.shipmentRecords} aria-labelledby="shipment-records">
    <h3 id="shipment-records">Costo y soportes del envío</h3>
    {(actualCostCop !== null || savedFiles.length > 0) && <dl>
      {actualCostCop !== null && <div><dt>Costo real del envío</dt><dd>{money(actualCostCop)} COP</dd></div>}
      {savedFiles.map(({ label, kind, file }) => file && <div key={kind}>
        <dt>{label}</dt>
        <dd><a className="text-link" href={`/proveedores/pedidos/${id}/archivos/${kind}`}>
          Descargar {file.name}
        </a></dd>
      </div>)}
    </dl>}
    {(actualCostCop === null || missingFiles.length > 0) && <form action={action}>
      <fieldset disabled={pending} className={styles.form}>
        {actualCostCop === null && <label>Costo real del envío (COP)
          <input type="number" min="0" max="999999999999" step="1" name="actualCostCop" value={amount}
            onChange={event => setAmount(event.target.value)} />
        </label>}
        {missingFiles.map(({ field, label }) => <label key={field}>{label}
          <input type="file" name={field} accept={accept} aria-describedby="shipment-file-limits"
            onChange={event => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.setCustomValidity(file && (!file.size || file.size > limits.maxBytes)
                ? "Adjunta un archivo que tenga contenido y pese hasta 2 MB." : "");
            }} />
        </label>)}
        {missingFiles.length > 0 && <small id="shipment-file-limits">PDF, JPG o PNG de hasta 2 MB por archivo.</small>}
        {result.error && <p role="alert" className={styles.error}>{result.error}</p>}
        <button className="btn primary">{pending ? "Guardando…" : "Guardar datos del envío"}</button>
      </fieldset>
    </form>}
    {result.saved && !pending && <p role="status">Datos del envío guardados.</p>}
  </section>;
}
