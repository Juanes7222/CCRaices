import departments from "@ccraices/shared/colombia.json";
import type { DeliveryAddress, SavedCustomerAddress } from "@ccraices/shared/customers";
import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { z } from "zod";
import { CatalogDatabase } from "../catalog/catalog.database";

type Client = NonNullable<CatalogDatabase["client"]>;
type AddressTransaction = Pick<Client, "$queryRaw" | "savedCustomerAddress">;

export const addressText = z.string().trim().max(160).regex(/^[^\p{Cc}]+$/u);

const addressSchema = z.strictObject({
  departmentCode: z.string().regex(/^\d{2}$/),
  municipalityCode: z.string().regex(/^\d{5}$/),
  addressLine: addressText.min(6),
  addressDetails: z.union([addressText, z.string().trim().length(0)]).default(""),
});

function parseAddress(input: unknown): DeliveryAddress {
  const parsed = addressSchema.safeParse(input);
  if (!parsed.success) throw new BadRequestException("Revisa el departamento, el municipio y la dirección de entrega.");
  const department = departments.find(({ code }) => code === parsed.data.departmentCode);
  if (!department?.municipalities.some(({ code }) => code === parsed.data.municipalityCode)) {
    throw new BadRequestException("Selecciona un municipio del departamento elegido.");
  }
  return parsed.data;
}

function validateId(id: string) {
  if (!z.uuid().safeParse(id).success) throw new BadRequestException("Revisa la dirección seleccionada.");
}

async function lockAddresses(tx: AddressTransaction, customerId: string) {
  await tx.$queryRaw`
    SELECT pg_advisory_xact_lock(hashtextextended(${"raices:customer-addresses:" + customerId}, 0))::text
  `;
}

async function chooseDefault(tx: AddressTransaction, customerId: string, id: string) {
  await tx.savedCustomerAddress.updateMany({ where: { customerId, isDefault: true, id: { not: id } }, data: { isDefault: false } });
  const { count } = await tx.savedCustomerAddress.updateMany({ where: { customerId, id }, data: { isDefault: true } });
  if (!count) throw new NotFoundException("La dirección guardada no está disponible.");
}

export async function saveCustomerAddress(tx: AddressTransaction, customerId: string, address: DeliveryAddress) {
  await lockAddresses(tx, customerId);
  const [saved] = await tx.$queryRaw<{ id: string }[]>`
    INSERT INTO public.saved_customer_addresses
      (customer_id, department_code, municipality_code, address_line, address_details, saved_at)
    VALUES (${customerId}::uuid, ${address.departmentCode}, ${address.municipalityCode},
      ${address.addressLine}, ${address.addressDetails}, statement_timestamp())
    ON CONFLICT ON CONSTRAINT saved_customer_addresses_destination_key
    DO UPDATE SET saved_at = statement_timestamp()
    RETURNING id
  `;
  await chooseDefault(tx, customerId, saved.id);
}

const latestFirst = [{ savedAt: "desc" }, { id: "desc" }] as const;

@Injectable()
export class CustomerAddressesService {
  constructor(private readonly database: CatalogDatabase) {}

  private get client() {
    if (!this.database.client) throw new ServiceUnavailableException("Las direcciones guardadas no están disponibles.");
    return this.database.client;
  }

  list(customerId: string): Promise<SavedCustomerAddress[]> {
    return this.client.savedCustomerAddress.findMany({
      where: { customerId },
      orderBy: [{ isDefault: "desc" }, ...latestFirst],
      select: { id: true, departmentCode: true, municipalityCode: true, addressLine: true, addressDetails: true, isDefault: true },
    });
  }

  async add(customerId: string, input: unknown) {
    const address = parseAddress(input);
    await this.client.$transaction(async tx => {
      await lockAddresses(tx, customerId);
      const current = await tx.savedCustomerAddress.findFirst({ where: { customerId, isDefault: true }, select: { id: true } });
      const { count } = await tx.savedCustomerAddress.createMany({
        data: { ...address, customerId, isDefault: !current }, skipDuplicates: true,
      });
      if (!count) throw new ConflictException("Esta dirección ya está guardada en tu cuenta.");
    });
  }

  async edit(customerId: string, id: string, input: unknown) {
    validateId(id);
    const address = parseAddress(input);
    const { count } = await this.client.savedCustomerAddress.updateMany({ where: { customerId, id }, data: address })
      .catch((error: unknown) => {
        if ((error as { code?: string })?.code === "P2002") throw new ConflictException("Esta dirección ya está guardada en tu cuenta.");
        throw error;
      });
    if (!count) throw new NotFoundException("La dirección guardada no está disponible.");
  }

  async setDefault(customerId: string, id: string) {
    validateId(id);
    await this.client.$transaction(async tx => {
      await lockAddresses(tx, customerId);
      await chooseDefault(tx, customerId, id);
    });
  }

  async remove(customerId: string, id: string) {
    validateId(id);
    await this.client.$transaction(async tx => {
      await lockAddresses(tx, customerId);
      const address = await tx.savedCustomerAddress.findFirst({ where: { customerId, id }, select: { isDefault: true } });
      if (!address) throw new NotFoundException("La dirección guardada no está disponible.");
      await tx.savedCustomerAddress.delete({ where: { customerId, id } });
      if (address.isDefault) {
        const replacement = await tx.savedCustomerAddress.findFirst({ where: { customerId }, orderBy: [...latestFirst], select: { id: true } });
        if (replacement) await chooseDefault(tx, customerId, replacement.id);
      }
    });
  }
}
