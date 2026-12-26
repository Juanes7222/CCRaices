import { Storefront } from "./storefront";

export const dynamic = "force-dynamic";

export default function HomePage() {
  return <Storefront destination={{ kind: "home" }} />;
}
