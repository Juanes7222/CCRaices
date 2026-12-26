import { loadCatalog, Storefront } from "../../storefront";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const { stores } = await loadCatalog();
  const entry = stores.find(e => e.id === slug);
  return { title: entry ? entry.name + " | Raíces" : "Raíces" };
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  return <Storefront destination={{ kind: "shop", slug }} />;
}
