import departments from "@ccraices/shared/colombia.json";
import type { DeliveryAddress } from "@ccraices/shared/customers";

export const emptyAddress: DeliveryAddress = { departmentCode: "", municipalityCode: "", addressLine: "", addressDetails: "" };

export function deliveryLocality({ departmentCode, municipalityCode }: DeliveryAddress) {
  const department = departments.find(({ code }) => code === departmentCode);
  const municipality = department?.municipalities.find(({ code }) => code === municipalityCode);
  if (!department || !municipality) return `${municipalityCode}, ${departmentCode}`;
  return municipality.name === department.name ? department.name : `${municipality.name}, ${department.name}`;
}
