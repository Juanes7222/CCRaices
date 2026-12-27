import type { StoreTeam } from "@ccraices/shared/supplier-catalog";
import { adminRequest } from "../../administracion/catalogo/access";
import { CatalogWorkspace } from "../tienda/catalog-ui";
import { Team } from "./team";

export const metadata = { title: "Equipo de tienda | Raíces" };

export default async function TeamPage() {
  const team = await adminRequest<StoreTeam>("/permissions");
  return <CatalogWorkspace current="team">
    {"error" in team ? <p role="alert">{team.error}</p> : <Team team={team.data} />}
  </CatalogWorkspace>;
}
