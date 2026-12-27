import type { StoreProfileSettings } from "@ccraices/shared/suppliers";
import { adminRequest } from "../../administracion/catalogo/access";
import { CatalogWorkspace } from "../tienda/catalog-ui";
import { ProfileForm } from "./profile-form";

export const metadata = { title: "Configuración del negocio | Raíces" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ guardado?: string }> }) {
  const [result, { guardado }] = await Promise.all([adminRequest<StoreProfileSettings>("/store-profile"), searchParams]);
  return <CatalogWorkspace current="settings">
    <h1>Configuración del negocio</h1>
    {"error" in result ? <p role="alert">{result.error}</p> :
      <ProfileForm key={result.data.slug + ":" + result.data.revision} profile={result.data} saved={guardado === "1"} />}
  </CatalogWorkspace>;
}
