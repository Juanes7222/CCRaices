import { useEffect, useRef } from "react";

const reducedMotion = "(prefers-reduced-motion: reduce)";

export function useStorefrontMotion(route: string) {
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    const motion = window.matchMedia(reducedMotion);

    // Only stage content below the fold. Deep links and restored scroll positions
    // should never briefly hide content that the server has already painted.
    const candidates = main.current!.querySelectorAll<HTMLElement>(".section-heading, .track, .stories > a");
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        entry.target.removeAttribute("data-waiting");
      }
    }, { rootMargin: "0px 0px -24px" });

    if (!motion.matches) {
      const upcoming = Array.from(candidates).filter((element) =>
        element.getBoundingClientRect().top >= window.innerHeight
      );
      for (const element of upcoming) {
        element.dataset.waiting = "";
        observer.observe(element);
      }
    }

    function finishReveals() {
      observer.disconnect();
      for (const element of candidates) delete element.dataset.waiting;
    }
    motion.addEventListener("change", finishReveals);
    return () => {
      finishReveals();
      motion.removeEventListener("change", finishReveals);
    };
  }, [route]);

  return main;
}

export function animatePanelChange(dialog: HTMLDialogElement, direction: 1 | -1) {
  if (document.documentElement.hasAttribute("data-keyboard") || window.matchMedia(reducedMotion).matches) return;
  const content = dialog.querySelector(".panel-content");
  return content?.animate(
    [
      { opacity: 0.45, transform: `translateX(${direction * 14}px)` },
      { opacity: 1, transform: "translateX(0)" },
    ],
    { duration: 215, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
  );
}
