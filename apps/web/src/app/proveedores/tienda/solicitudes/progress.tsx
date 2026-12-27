import { Check } from "lucide-react";
import type { Step } from "./steps";
import styles from "../catalog.module.css";

export function ProposalProgress({ steps, current }: { steps: Step[]; current: number }) {
  return <ol className={styles.steps} aria-label="Progreso">
    {[...steps.map(step => step.title), "Revisión"].map((title, index) =>
      <li key={title} aria-current={current === index ? "step" : undefined} data-done={index < current}>
        <span>{index < current ? <Check aria-label="Completado" /> : index + 1}</span>{title}
      </li>)}
  </ol>;
}
