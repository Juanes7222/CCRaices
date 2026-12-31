import type { OrderDetail } from "@ccraices/shared/orders";
import { Package } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";
import { productThumbnail } from "../../media/product-thumbnail";
import styles from "./detail.module.css";

export type ProductLine = OrderDetail["lines"][number] & { photo?: string | null };

export function OrderProduct({ line, children }: { line?: ProductLine; children?: ReactNode }) {
  return <span className={styles.product}>
    {line?.photo ? <Image src={productThumbnail(line.photo)} width={56} height={56} alt="" unoptimized />
      : <span className={styles.placeholder}><Package aria-hidden /></span>}
    <span>
      <strong>{line?.name ?? "Pedido"}</strong>
      {line?.variant && line.variant !== "Estándar" && <small>{line.variant}</small>}
      {children}
    </span>
  </span>;
}
