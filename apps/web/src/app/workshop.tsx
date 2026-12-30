import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";
import type { Shop } from "../data/market";

type Identity = Pick<Shop, "themeColor" | "stampColor" | "coverColor" | "focusX" | "focusY">;
type Emblem = Pick<Shop, "name" | "logo" | "stamp" | "stampColor">;

export function coverPosition(shop: Pick<Shop, "focusX" | "focusY">) {
  return (shop.focusX ?? 50) + "% " + (shop.focusY ?? 46) + "%";
}

function stampStyle(color: string) {
  return { "--stamp-ink": color, "--stamp-paper": luminance(color) > .25 ? "#241710" : "var(--panel)" };
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4);
  });
  return .2126 * r + .7152 * g + .0722 * b;
}

// Keep the hue while ensuring readable controls on light paper.
function inkColor(color: string) {
  if (luminance(color) <= .13) return color;
  const rgb = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
  for (let scale = .95; scale > 0; scale -= .05) {
    const hex = "#" + rgb.map(c => Math.round(c * scale).toString(16).padStart(2, "0")).join("");
    if (luminance(hex) <= .13) return hex;
  }
  return "#211208";
}

function paperTint(pigment: string) {
  return "#" + [255, 253, 248].map((base, i) => {
    const channel = parseInt(pigment.slice(1 + i * 2, 3 + i * 2), 16);
    return Math.round(.87 * base + .13 * channel).toString(16).padStart(2, "0");
  }).join("");
}

export function workshopColors(shop: Identity): CSSProperties & Record<`--${string}`, string> {
  const pigment = /^#[\da-f]{6}$/i.test(shop.themeColor) ? shop.themeColor : "#884a2e";
  const ink = inkColor(pigment);
  const stamp = shop.stampColor ?? ink;
  const paper = shop.coverColor ?? paperTint(pigment);
  const bg = luminance(paper);
  const title = (bg + .05) / (luminance(ink) + .05) >= 4.5 ? ink : bg < .18 ? "#ffffff" : "#000000";
  return {
    "--pigment": pigment, "--workshop": ink, "--cover-paper": paper, "--cover-title": title,
    ...stampStyle(stamp), "--cover-focus": coverPosition(shop),
  };
}

export const stampLabels: Record<string, string> = {
  initial: "Inicial", bag: "Bolso", shoe: "Zapato", yarn: "Ovillo", dress: "Vestido", weave: "Telar",
  hoop: "Bastidor", shirt: "Camiseta", flower: "Flor", coffee: "Café", pot: "Cerámica", none: "Sin sello",
};

const stamps: Record<string, string> = {
  bag: "M7 20Q7 17 11 17H37Q41 17 41 20L43 37Q43 40 40 40H8Q5 40 5 37ZM16 17V14A8 8 0 0 1 32 14V17M7 21Q9 29 21 29M41 21Q39 29 27 29M21 26H27V32H21ZM10 33L10 36H14M34 36H38L38 33",
  shoe: "M5 18L4 32Q8 35 16 34V32L29 35Q39 36 44 32Q45 26 38 25Q29 24 22 13L17 14Q13 22 5 18ZM5 29Q11 28 23 31Q36 34 44 29M17 30Q16 21 21 19M24 16L20 19M27 19L23 22M30 22L26 25M32 24Q29 28 30 32",
  yarn: "M37 24A15 15 0 1 1 7 24A15 15 0 0 1 37 24ZM8 21Q23 21 31 12M7 25Q24 25 34 15M8 29Q26 28 36 19M13 17L18 10M16 19L24 9M12 29L20 38M17 28L26 38M22 27L30 36M27 25L34 32M32 35Q39 41 44 36M29 10L34 4M36 14L43 11",
  dress: "M18 5L13 9L17 15L19 20Q10 29 7 39Q24 45 41 39Q38 29 29 20L31 15L35 9L30 5Q24 18 18 5ZM18 18H30M19 21H29M21 25L16 40M27 25L32 40M24 31V41",
  weave: "M7 9H41V37H7ZM7 15H41M7 31H41M8 23L16 16L24 23L32 16L40 23L32 30L24 23L16 30ZM16 21L19 23L16 25L13 23ZM32 21L35 23L32 25L29 23ZM10 37V42M17 37V42M24 37V42M31 37V42M38 37V42",
  hoop: "M41 25A17 17 0 1 1 7 25A17 17 0 1 1 41 25ZM21 8V4H27V8M24 35Q23 23 28 16M24 30Q16 30 15 23Q22 22 24 30ZM24 35Q26 27 34 27Q34 34 24 35ZM26 21Q17 20 20 14Q25 13 26 21Q29 12 34 16Q34 22 26 21Z",
  shirt: "M16 7L5 14L10 22L15 19V41H33V19L38 22L43 14L32 7Q24 10 16 7ZM16 7Q24 22 32 7M19 32Q18 19 30 20Q31 31 19 32ZM19 32L26 24",
  flower: "M24 28Q19 17 24 8Q29 17 24 28ZM24 28Q10 25 9 14Q21 14 24 28ZM24 28Q38 25 39 14Q27 14 24 28ZM24 28V42M24 38Q13 38 10 30Q22 29 24 38ZM24 39Q36 39 38 31Q26 30 24 39Z",
  coffee: "M8 19H35V24Q35 38 22 38Q8 38 8 24ZM35 21Q44 19 43 25Q42 31 34 30M6 41H39M17 14Q12 10 17 6M25 14Q20 10 25 6M12 23H30",
  pot: "M17 6H31V10H17ZM19 10Q21 16 14 20Q2 27 16 41H32Q46 27 34 20Q27 16 29 10M12 23H36M10 29L15 25L21 31L27 25L33 31L38 27M12 34H36",
};

export function WorkshopStamp({ shop }: { shop: Emblem }) {
  if (shop.stamp === "none") return null;
  const path = stamps[shop.stamp];
  return <span className="workshop-stamp" aria-hidden style={shop.stampColor ? stampStyle(shop.stampColor) as CSSProperties : undefined}>
    {shop.stamp === "logo" && shop.logo ? <img src={shop.logo} alt="" /> :
      path ? <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.65"
        strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>
        : <span>{Array.from(shop.name.trim())[0]?.toUpperCase()}</span>}
  </span>;
}

type BannerShop = Identity & Emblem & Pick<Shop, "category" | "unit" | "image">;

export function StoreBanner({ shop, links, children, preview = false }: {
  shop: BannerShop; links: ReactNode; children?: ReactNode; preview?: boolean;
}) {
  const Title = preview ? "strong" : "h1";
  return <section className="store-cover">
    <div className="store-sign">
      <Title>{shop.name}</Title>
      <p>{shop.category} <span>Local {shop.unit}</span></p>
      <div className="store-caption">{links}</div>
    </div>
    {(shop.image || shop.stamp !== "none") && <div className="store-window">
      {shop.image && <Image src={shop.image} alt="" fill unoptimized preload={!preview} />}
      <WorkshopStamp shop={shop} />
    </div>}
    {children}
  </section>;
}
