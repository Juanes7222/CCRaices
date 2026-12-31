import { Check, type LucideIcon } from "lucide-react";
import styles from "./detail.module.css";

type Step = { label: string; Icon: LucideIcon };

export function Milestones({ label, steps, current }: { label: string; steps: readonly Step[]; current: number }) {
  return <ol className={styles.milestones} aria-label={label}>
    {steps.map(({ label, Icon }, index) => {
      const completed = index < current;
      return <li key={label} aria-current={index === current ? "step" : undefined} className={completed ? styles.completed : undefined}>
        <span>{completed ? <Check aria-hidden /> : <Icon aria-hidden />}</span>
        <span className={styles.stageLabel}>{label}{completed && <span className="sr-only"> (completado)</span>}</span>
      </li>;
    })}
  </ol>;
}
