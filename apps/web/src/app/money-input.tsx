import { useState, type ChangeEvent, type ComponentPropsWithoutRef } from "react";

type MoneyInputProps = Pick<ComponentPropsWithoutRef<"input">,
  "id" | "required" | "placeholder" | "onFocus" | "onBlur" | "aria-label" | "aria-invalid" | "aria-describedby"> & {
  name: string;
  value?: string;
  onValueChange?: (value: string) => void;
  maxDigits?: number;
  allowZero?: boolean;
};

function formatPesos(value: string) {
  return /^\d+$/.test(value) ? value.replace(/\B(?=(\d{3})+(?!\d))/g, ".") : value;
}

const positivePesos = "[1-9][0-9]{0,2}(\\.[0-9]{3})*";

export function MoneyInput({ name, value, onValueChange, maxDigits = 12, allowZero = false, ...props }: MoneyInputProps) {
  const [localValue, setLocalValue] = useState("");
  const amount = value ?? localValue;
  const formatted = formatPesos(amount);
  const maxFormattedLength = maxDigits + Math.floor((maxDigits - 1) / 3);
  const pattern = `(?=.{1,${maxFormattedLength}}$)${allowZero ? `(?:0|${positivePesos})` : positivePesos}`;

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const edit = event.nativeEvent as InputEvent;
    const text = input.value.trim().replace(/^\$\s*/, "");
    const typingDigit = edit.inputType === "insertText" && /^\d$/.test(edit.data ?? "");
    const editingDigits = /^\d+$/.test(amount) && (typingDigit || edit.inputType?.startsWith("delete"));
    const ungroup = (editingDigits && /^[\d.]*$/.test(text)) || /^\d{1,3}(\.\d{3})+$/.test(text);
    const ungrouped = ungroup ? text.replaceAll(".", "") : text;
    const digits = ungrouped.replace(/^0+(?=\d+$)/, "");
    const next = formatPesos(digits);

    if (next !== input.value) {
      // Keep the caret next to the edited digit when the separators move.
      const digitsBeforeCaret = input.value.slice(0, input.selectionStart ?? input.value.length).replace(/\D/g, "").length;
      const removedZeros = ungrouped.length - digits.length;
      let remaining = Math.max(0, digitsBeforeCaret - removedZeros);
      let caret = 0;
      while (remaining > 0 && caret < next.length) {
        if (next[caret] !== ".") remaining--;
        caret++;
      }
      if (digits === amount && edit.inputType === "deleteContentForward" && next[caret] === ".") caret++;
      input.value = next;
      input.setSelectionRange(caret, caret);
    }

    if (value === undefined) setLocalValue(digits);
    onValueChange?.(digits);
  }

  return <>
    <input {...props} type="text" inputMode="numeric" autoComplete="off" value={formatted}
      pattern={pattern} onChange={handleChange} />
    <input type="hidden" name={name} value={amount} />
  </>;
}
