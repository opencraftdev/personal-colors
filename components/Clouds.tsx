"use client";

import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

// Lapisan langit: sun glow + awan ambient yang drift pelan. Murni dekoratif.
export default function Clouds() {
  const ref = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      gsap.utils.toArray<HTMLElement>(".ambient-cloud").forEach((el, i) => {
        gsap.to(el, {
          x: i % 2 ? -70 : 70,
          y: i % 3 ? 10 : -14,
          duration: 24 + i * 5,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
        });
      });
    },
    { scope: ref }
  );

  const clouds = [
    { top: "5%", left: "-8%", w: "w-96", opacity: 0.95 },
    { top: "12%", left: "60%", w: "w-80", opacity: 0.85 },
    { top: "36%", left: "76%", w: "w-64", opacity: 0.6 },
    { top: "50%", left: "-5%", w: "w-72", opacity: 0.5 },
    { top: "70%", left: "52%", w: "w-96", opacity: 0.4 },
    { top: "82%", left: "12%", w: "w-64", opacity: 0.35 },
  ];

  return (
    <div ref={ref} aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
      {/* sun glow senja di kanan atas */}
      <div
        className="absolute -right-40 -top-40 h-[34rem] w-[34rem] rounded-full"
        style={{
          background:
            "radial-gradient(circle, rgba(242,184,160,0.55) 0%, rgba(242,184,160,0.18) 45%, transparent 70%)",
        }}
      />
      {/* semburat ungu-mimpi tipis di kiri bawah */}
      <div
        className="absolute -bottom-52 -left-40 h-[30rem] w-[30rem] rounded-full"
        style={{
          background:
            "radial-gradient(circle, rgba(183,168,224,0.30) 0%, rgba(183,168,224,0.10) 50%, transparent 72%)",
        }}
      />
      {clouds.map((c, i) => (
        <CloudShape
          key={i}
          className={`ambient-cloud absolute ${c.w} text-white`}
          style={{ top: c.top, left: c.left, opacity: c.opacity, filter: "blur(7px)" }}
        />
      ))}
    </div>
  );
}

// Bentuk awan fluffy dari gabungan lingkaran + highlight lembut di puncak.
// Dipakai untuk awan ambient dan swatch-awan di Report.
export function CloudShape({
  className,
  style,
  fill = "currentColor",
}: {
  className?: string;
  style?: React.CSSProperties;
  fill?: string;
}) {
  return (
    <svg viewBox="0 0 120 72" className={className} style={style} aria-hidden>
      <g fill={fill}>
        <circle cx="28" cy="48" r="17" />
        <circle cx="50" cy="32" r="23" />
        <circle cx="77" cy="40" r="19" />
        <circle cx="96" cy="52" r="13" />
        <rect x="24" y="46" width="80" height="18" rx="9" />
      </g>
      {/* highlight plush di puncak awan */}
      <ellipse cx="49" cy="24" rx="15" ry="8" fill="#ffffff" opacity="0.35" />
      <ellipse cx="78" cy="32" rx="10" ry="5" fill="#ffffff" opacity="0.22" />
    </svg>
  );
}
