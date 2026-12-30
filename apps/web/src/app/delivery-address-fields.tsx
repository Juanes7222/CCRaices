import departments from "@ccraices/shared/colombia.json";
import type { DeliveryAddress } from "@ccraices/shared/customers";

export function DeliveryAddressFields({ value, onChange }: {
  value: DeliveryAddress;
  onChange: (address: DeliveryAddress) => void;
}) {
  const { departmentCode, municipalityCode, addressLine, addressDetails } = value;
  const department = departments.find(({ code }) => code === departmentCode);

  return <>
    <div className="shipment-fields">
      <label>Departamento
        <select name="departmentCode" value={departmentCode} required onChange={event => {
          onChange({ ...value, departmentCode: event.target.value, municipalityCode: "" });
        }}>
          <option value="">Elige el departamento</option>
          {departments.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
        </select>
      </label>
      <label>Municipio
        <select name="municipalityCode" value={municipalityCode} required disabled={!department}
          onChange={event => onChange({ ...value, municipalityCode: event.target.value })}>
          <option value="">Elige el municipio</option>
          {department?.municipalities.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
        </select>
      </label>
    </div>
    <div className="shipment-fields delivery-fields">
      <label>Dirección de entrega
        <input name="addressLine" required minLength={6} maxLength={160} placeholder="Calle 10 # 12-34"
          value={addressLine} onChange={event => onChange({ ...value, addressLine: event.target.value })} />
      </label>
      <label>Complemento (opcional)
        <input name="addressDetails" maxLength={160} placeholder="Apto., barrio o referencia"
          value={addressDetails} onChange={event => onChange({ ...value, addressDetails: event.target.value })} />
      </label>
    </div>
  </>;
}
