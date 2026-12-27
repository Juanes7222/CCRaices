import { CircleCheck, Package, Pencil, Tag, Truck } from "lucide-react";
import type { ReactNode } from "react";
import Image from "next/image";
import { money } from "../../../../data/market";
import { StoreLink as Link } from "../../../store-link";
import type { ProductValues } from "./product-fields";
import { ProposalProgress } from "./progress";
import type { Step } from "./steps";
import s from "./review.module.css";

export function ProductReview({ values, editPath, steps, direct, children, photoId }: {
  values: ProductValues; editPath: string; steps: Step[]; direct: boolean; children: ReactNode; photoId?: string;
}) {
  const decimal = (value: string) => value.replace(".", ",");
  const dimensions = [values.lengthCm, values.widthCm, values.heightCm].map(decimal).join(" × ");
  const sections = [
    {
      title: values.name, icon: Package,
      rows: [
        ["Categoría", values.category], ["Código SKU", values.sku.toLowerCase()],
        ["Presentación", values.variants.split(",").map(item => item.trim()).join(", ")],
      ],
      note: values.description,
    },
    {
      title: "Venta", icon: Tag,
      rows: [
        ["Precio de venta", money(Number(values.priceCop)) + " COP"],
        ["Inventario", values.onHand + (values.onHand === "1" ? " unidad" : " unidades")],
        ["Preparación", values.leadTime],
      ],
    },
    {
      title: "Envío", icon: Truck,
      rows: [
        ["Peso del producto", decimal(values.weightKg) + " kg"],
        ["Peso con empaque", decimal(values.packedWeightKg) + " kg"],
        ["Largo × ancho × alto", dimensions + " cm"],
      ],
      note: direct ? undefined : values.reason,
    },
  ];
  return <div className={s.review}>
    <h1>{direct ? "Revisa el producto" : "Revisa tu propuesta"}</h1>
    <ProposalProgress current={steps.length} steps={steps} />
    <div className={s.sheet}>
      {sections.map(({ title, icon: Icon, rows, note }, index) => <section key={steps[index].title}>
        <header>
          <h2>{index === 0 && photoId ? <Image src={"/media/borradores/" + photoId} alt="" width={72} height={72} unoptimized /> : <Icon aria-hidden />}{title}</h2>
          <Link href={editPath + index} back><Pencil aria-hidden />Editar<span className="sr-only"> {steps[index].title}</span></Link>
        </header>
        <dl>
          {rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          {note && <div className={s.note}><dt>{index === 0 ? "Descripción" : "Motivo de la solicitud"}</dt><dd>{note}</dd></div>}
        </dl>
      </section>)}
      <div className={s.actions}>
        <span><CircleCheck aria-hidden />Borrador guardado</span>
        {children}
      </div>
    </div>
  </div>;
}
