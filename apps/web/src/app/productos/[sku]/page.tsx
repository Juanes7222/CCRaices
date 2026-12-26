import { loadCatalog, Storefront } from "../../storefront";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ sku: string }> };

export async function generateMetadata({ params }: Props) {
  const { sku } = await params;
  const { products } = await loadCatalog();
  const entry = products.find(e => e.sku === sku);
  return { title: entry ? entry.name + " | Raíces" : "Raíces" };
}

export default async function Page({ params }: Props) {
  const { sku } = await params;
  return <Storefront destination={{ kind: "product", sku }} />;
}
