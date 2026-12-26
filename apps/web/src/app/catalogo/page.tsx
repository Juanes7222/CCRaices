import { Storefront } from "../storefront";

export const dynamic = "force-dynamic";
export const metadata = { title: "Catálogo | Raíces" };

export default function Page() {
  return <Storefront destination={{ kind: "catalog" }} />;
}
