export function Brand() {
  return <span className="brand">
    <svg width="34" height="37" viewBox="0 0 34 37" fill="currentColor" aria-hidden>
      <path d="M17 1Q5 11 17 19Q29 11 17 1ZM1 10Q1 24 15 23Q14 12 1 10ZM33 10Q33 24 19 23Q20 12 33 10Z"/>
      <path d="M17 17V35M17 23C17 30 8 25 3 31M17 23C17 30 26 25 31 31M17 26Q17 31 10 34M17 26Q17 31 24 34" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
    </svg>Raíces
  </span>;
}

export function Monogram({ name }: { name: string }) {
  const words = name.trim().split(/\s+/);
  return <span className="monogram" aria-hidden>{(words[0].slice(0, 1) + (words.length > 1 ? words.at(-1)?.slice(0, 1) : "")).toUpperCase()}</span>;
}
