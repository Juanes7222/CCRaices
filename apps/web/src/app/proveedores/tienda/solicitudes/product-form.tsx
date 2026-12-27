import type { ComponentProps } from "react";
import { catalogRequest } from "../catalog-data";
import { ProposalForm } from "./forms";
import { ProductEditor } from "./product-editor";

export async function ProductForm({ selectedCategory, ...props }: Omit<ComponentProps<typeof ProposalForm>, "categories">) {
  if (props.context.kind !== "SOL-01" && props.context.kind !== "SOL-02") return <ProposalForm {...props} />;
  const result = await catalogRequest<string[]>("/categories");
  if ("error" in result) return <p role="alert">{result.error}</p>;
  if (props.context.kind === "SOL-01") return <ProductEditor {...props} categories={result.data} />;
  return <ProposalForm {...props} categories={result.data}
    selectedCategory={selectedCategory && result.data.includes(selectedCategory) ? selectedCategory : undefined} />;
}
