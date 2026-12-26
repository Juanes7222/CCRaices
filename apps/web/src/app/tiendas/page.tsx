import { Storefront } from "../storefront";

export const dynamic = "force-dynamic";
export const metadata = { title: "Nuestras tiendas | Raíces" };

export default function Page() {
  return <Storefront destination={{ kind: "directory" }} />;
}
