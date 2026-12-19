"use client";

/**
 * Эффекты страницы «Студия Леммус», перенесённые из исходников simakoov.ru (репозиторий smkv,
 * src/components/effects). Там они написаны на MUI + motion; здесь — на framer-motion и обычных
 * стилях, без MUI. Все эффекты гаснут при `prefers-reduced-motion` и на сенсорных экранах.
 */

import { motion, useMotionValue, useReducedMotion, useScroll, useSpring } from "framer-motion";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { BREAKING_SPACE_SPLIT, ONLY_BREAKING_SPACE } from "./studio-typo";

export const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Медиа-запрос без расхождения гидрации: на сервере и в первом кадре — `false`, поэтому все
 * эффекты, завязанные на точный указатель, включаются только после монтирования.
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(query);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Появление снизу при входе в экран. */
export function Reveal({
  children,
  delay = 0,
  y = 32,
  className,
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.8, delay, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

/** Тонкая линия прогресса прокрутки над шапкой. */
export function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 120, damping: 28, mass: 0.3 });
  return (
    <motion.div
      aria-hidden
      style={{ scaleX, transformOrigin: "0 50%" }}
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-px bg-[var(--st-accent)]"
    />
  );
}

/** Шумовое «зерно» поверх всей страницы. */
export function GrainOverlay() {
  return <div aria-hidden className="st-grain pointer-events-none fixed inset-[-10%] z-[55] opacity-[0.05]" />;
}

/**
 * Точка + отстающее кольцо вместо системного курсора; кольцо растёт над ссылками и кнопками.
 * Над элементом с `data-cursor="…"` вместо кольца раскрывается лаймовый круг с этой подписью
 * (по мотивам illan.ru: «zoom»-появление над кейсами). `data-cursor-tone="dark"` красит курсор в тёмный —
 * над светлыми блоками и элементами, которые сами заливаются акцентом при наведении.
 */
export function CustomCursor() {
  const reduce = useReducedMotion();
  const fine = useMediaQuery("(pointer: fine)");
  const [hover, setHover] = useState(false);
  const [label, setLabel] = useState<string | null>(null);
  const [dark, setDark] = useState(false);
  const [visible, setVisible] = useState(false);
  const x = useMotionValue(-100);
  const y = useMotionValue(-100);
  const rx = useSpring(x, { stiffness: 180, damping: 22, mass: 0.5 });
  const ry = useSpring(y, { stiffness: 180, damping: 22, mass: 0.5 });
  const active = !reduce && fine;

  useEffect(() => {
    if (!active) return;
    let lastX = -1;
    let lastY = -1;
    const inspect = (target: Element | null) => {
      setHover(!!target?.closest?.("a, button, summary"));
      const labelled = target?.closest?.("[data-cursor]");
      setLabel(labelled?.getAttribute("data-cursor") || null);
      setDark(target?.closest?.("[data-cursor-tone]")?.getAttribute("data-cursor-tone") === "dark");
    };
    const move = (e: PointerEvent) => {
      lastX = e.clientX;
      lastY = e.clientY;
      x.set(e.clientX);
      y.set(e.clientY);
      setVisible(true);
      inspect(e.target as Element | null);
    };
    // При прокрутке колесом мышь стоит, а под ней уже другой элемент: без пересчёта круг
    // «Смотреть» оставался бы висеть над подвалом.
    const scroll = () => {
      if (lastX >= 0) inspect(document.elementFromPoint(lastX, lastY));
    };
    const leave = () => setVisible(false);
    window.addEventListener("pointermove", move);
    window.addEventListener("scroll", scroll, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("scroll", scroll);
      document.documentElement.removeEventListener("pointerleave", leave);
    };
  }, [active, x, y]);

  if (!active) return null;

  return (
    <>
      <motion.div
        aria-hidden
        style={{ x, y, translateX: "-50%", translateY: "-50%" }}
        animate={{ opacity: visible && !label ? 1 : 0 }}
        className={cn("pointer-events-none fixed left-0 top-0 z-[70] h-2 w-2 rounded-full transition-colors duration-300", dark ? "bg-[var(--st-bg)]" : "bg-[var(--st-accent)]")}
      />
      <motion.div
        aria-hidden
        style={{ x: rx, y: ry, translateX: "-50%", translateY: "-50%" }}
        animate={{ opacity: visible && !label ? 1 : 0, scale: hover ? 1.8 : 1 }}
        className={cn("pointer-events-none fixed left-0 top-0 z-[70] h-9 w-9 rounded-full border transition-colors duration-300", dark ? "border-[rgba(3,3,3,0.7)]" : "border-[var(--st-accent-70)]")}
      />
      <motion.div
        aria-hidden
        style={{ x: rx, y: ry, translateX: "-50%", translateY: "-50%" }}
        initial={false}
        animate={{ opacity: visible && label ? 1 : 0, scale: visible && label ? 1 : 0.2 }}
        transition={{ duration: 0.4, ease: EASE }}
        className={cn(
          "st-micro pointer-events-none fixed left-0 top-0 z-[70] grid h-[128px] w-[128px] place-items-center rounded-full text-[16px] tracking-[0.12em] transition-colors duration-300",
          dark
            ? "bg-[var(--st-bg)] text-[var(--st-accent)] shadow-[0_0_40px_rgba(0,0,0,0.35)]"
            : "bg-[var(--st-accent)] text-[var(--st-bg)] shadow-[0_0_40px_var(--st-accent-35)]",
        )}
      >
        {label}
      </motion.div>
    </>
  );
}

/** Кнопка тянется за курсором в пределах `strength` пикселей. */
export function MagneticButton({ children, strength = 10 }: { children: ReactNode; strength?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const x = useSpring(useMotionValue(0), { stiffness: 200, damping: 15, mass: 0.4 });
  const y = useSpring(useMotionValue(0), { stiffness: 200, damping: 15, mass: 0.4 });

  const onMove = (e: React.PointerEvent) => {
    if (reduce || !ref.current || e.pointerType !== "mouse") return;
    const r = ref.current.getBoundingClientRect();
    const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    const dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    x.set(Math.max(-1, Math.min(1, dx)) * strength);
    y.set(Math.max(-1, Math.min(1, dy)) * strength);
  };
  const onLeave = () => {
    x.set(0);
    y.set(0);
  };

  return (
    <motion.div ref={ref} style={{ x, y, display: "inline-block" }} onPointerMove={onMove} onPointerLeave={onLeave}>
      {children}
    </motion.div>
  );
}

/**
 * Общие обработчики для всех VariableProximity: один pointermove, один scroll и один кадр на всю
 * страницу. Раньше у каждого экземпляра (их больше двадцати) были свои слушатели, и каждый на каждом
 * кадре прокрутки сам лез в раскладку.
 */
const proximityPainters = new Set<() => void>();
let proximityPointer: { x: number; y: number } | null = null;
let proximityFrame = 0;
let proximityBound = false;

function scheduleProximity() {
  if (proximityFrame) return;
  proximityFrame = requestAnimationFrame(() => {
    proximityFrame = 0;
    proximityPainters.forEach((paint) => paint());
  });
}

function bindProximity() {
  if (proximityBound) return;
  proximityBound = true;
  window.addEventListener(
    "pointermove",
    (e) => {
      proximityPointer = { x: e.clientX, y: e.clientY };
      scheduleProximity();
    },
    { passive: true },
  );
  document.documentElement.addEventListener("pointerleave", () => {
    proximityPointer = null;
    scheduleProximity();
  });
  window.addEventListener("scroll", scheduleProximity, { passive: true });
}

/**
 * Буквы «набухают» рядом с курсором (по мотивам React Bits «Variable Proximity»). Шрифт статический,
 * поэтому толщину добавляет обводка: ширина глифа не меняется, строка не прыгает. Буквы сгруппированы
 * в неразрывные слова, чтобы перенос строк шёл между словами.
 *
 * На буквы текст режется, только пока он рядом с экраном: иначе на странице висели бы тысячи лишних
 * элементов, которые браузер пересчитывает при каждой раскладке.
 */
export function VariableProximity({
  text,
  strokeColor = "currentColor",
  radius = 1.6,
  minRadiusPx = 90,
  maxStroke = 0.035,
}: {
  text: string;
  strokeColor?: string;
  radius?: number;
  minRadiusPx?: number;
  maxStroke?: number;
}) {
  const rootRef = useRef<HTMLSpanElement>(null);
  const lettersRef = useRef<(HTMLSpanElement | null)[]>([]);
  const reduce = useReducedMotion();
  const fine = useMediaQuery("(pointer: fine)");
  const active = !reduce && fine;
  const [near, setNear] = useState(false);

  useEffect(() => {
    const root = rootRef.current;
    if (!active || !root) return;
    const io = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: "200px 0px" });
    io.observe(root);
    return () => io.disconnect();
  }, [active]);

  useEffect(() => {
    const root = rootRef.current;
    const letters = lettersRef.current.filter((el): el is HTMLSpanElement => !!el);
    if (!active || !near || !root || letters.length === 0) return;
    const fontSize = parseFloat(getComputedStyle(root).fontSize) || 16;
    const reach = Math.max(fontSize * radius, minRadiusPx);
    let lit = false;

    const clear = () => {
      if (!lit) return;
      for (const el of letters) el.style.webkitTextStrokeWidth = "0";
      lit = false;
    };
    const paint = () => {
      const pointer = proximityPointer;
      if (!pointer) return clear();
      const box = root.getBoundingClientRect();
      if (
        pointer.x < box.left - reach ||
        pointer.x > box.right + reach ||
        pointer.y < box.top - reach ||
        pointer.y > box.bottom + reach
      ) {
        return clear();
      }
      for (const el of letters) {
        const r = el.getBoundingClientRect();
        const d = Math.hypot(pointer.x - (r.left + r.width / 2), pointer.y - (r.top + r.height / 2));
        const t = Math.max(0, 1 - d / reach);
        const w = maxStroke * t * t * (3 - 2 * t);
        el.style.webkitTextStrokeWidth = w > 0.0005 ? `${w.toFixed(4)}em` : "0";
      }
      lit = true;
    };

    bindProximity();
    proximityPainters.add(paint);
    scheduleProximity();
    return () => {
      proximityPainters.delete(paint);
      letters.forEach((el) => (el.style.webkitTextStrokeWidth = "0"));
    };
  }, [active, near, text, radius, minRadiusPx, maxStroke]);

  if (!active || !near) return <span ref={rootRef}>{text}</span>;

  lettersRef.current = [];
  let index = 0;
  const letterStyle = {
    display: "inline-block",
    WebkitTextStrokeWidth: 0,
    WebkitTextStrokeColor: strokeColor,
    transition: "-webkit-text-stroke-width 0.15s ease-out",
  } as const;

  return (
    <span ref={rootRef}>
      {text.split(BREAKING_SPACE_SPLIT).map((part, wi) => {
        if (!part) return null;
        if (ONLY_BREAKING_SPACE.test(part)) return part;
        return (
          <span key={wi} style={{ display: "inline-block", whiteSpace: "nowrap" }}>
            {[...part].map((ch) => {
              const i = index++;
              return (
                <span
                  key={i}
                  ref={(el) => {
                    lettersRef.current[i] = el;
                  }}
                  style={letterStyle}
                >
                  {ch}
                </span>
              );
            })}
          </span>
        );
      })}
    </span>
  );
}

/**
 * Пиксельный переход между блоками (по мотивам runrobrun.com): полоса цвета `from`, в которой при
 * прокрутке снизу вверх поднимаются квадратные «пиксели» цвета `to` — лесенкой по колонкам, с
 * отдельными квадратами впереди края. К концу полоса целиком цвета `to` и сливается со следующим
 * блоком. Ячейки обновляются напрямую через style, без ререндера на каждый кадр прокрутки.
 */
// 24×3 квадратов: на 1440 полоса ~180 px (была 360 — читалась как пустой экран между блоками).
const PIXEL_COLS = 24;
const PIXEL_ROWS = 3;
/** Детерминированный «шум» 0..1: одинаковый на сервере и в браузере, без расхождений гидрации. */
const noise = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

export function PixelEdge({ from, to }: { from: string; to: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const cells = useRef<(HTMLSpanElement | null)[]>([]);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end 30%"] });

  useEffect(() => {
    if (reduce) return;
    const paint = (p: number) => {
      for (let c = 0; c < PIXEL_COLS; c++) {
        // Уровень колонки: общий подъём минус свой разброс, чтобы край шёл ступеньками.
        const level = p * (PIXEL_ROWS + 2.2) - noise(c) * 2.2;
        const top = Math.floor(level);
        for (let r = 0; r < PIXEL_ROWS; r++) {
          const stray = r === top + 1 && level > 0.4 && noise(c * 7 + r) < 0.3;
          const el = cells.current[r * PIXEL_COLS + c];
          if (el) el.style.opacity = r < level || stray ? "1" : "0";
        }
      }
    };
    paint(scrollYProgress.get());
    return scrollYProgress.on("change", paint);
  }, [reduce, scrollYProgress]);

  if (reduce) return null;

  return (
    <div
      ref={ref}
      aria-hidden
      className="relative grid w-full"
      style={{ background: from, aspectRatio: `${PIXEL_COLS} / ${PIXEL_ROWS}`, gridTemplateColumns: `repeat(${PIXEL_COLS}, 1fr)` }}
    >
      {/* Ряды сверху вниз в разметке, нумерация r — снизу вверх. */}
      {Array.from({ length: PIXEL_ROWS }, (_, i) => PIXEL_ROWS - 1 - i).map((r) =>
        Array.from({ length: PIXEL_COLS }, (_, c) => (
          <span
            key={`${r}-${c}`}
            ref={(el) => {
              cells.current[r * PIXEL_COLS + c] = el;
            }}
            // +1px перекрытия: без него между соседними ячейками просвечивают волосяные щели.
            style={{ background: to, opacity: 0, margin: "0 -0.5px -1px" }}
          />
        )),
      )}
    </div>
  );
}
