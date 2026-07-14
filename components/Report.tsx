"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { toPng } from "html-to-image";
import type { Analysis, Swatch } from "@/lib/analysis";
import type { Photo, Product } from "@/app/api/visuals/route";

type Visuals = {
  products: Record<"lip" | "blush" | "eyeshadow" | "foundation", Product[]>;
  photos: Record<"hijab" | "outfit" | "jewelry" | "glasses", Photo[]>;
};

gsap.registerPlugin(useGSAP);

const toneGradient = (hex: string) =>
  `radial-gradient(circle at 32% 28%, color-mix(in srgb, ${hex} 60%, white), ${hex} 72%)`;

// Bulatan tone warna — dipakai di semua swatch.
function ToneDot({ hex, className = "h-12 w-12" }: { hex: string; className?: string }) {
  return (
    <span
      className={`${className} rounded-full shadow-[inset_0_-3px_6px_rgba(30,42,58,0.18),0_3px_8px_-2px_rgba(30,42,58,0.25)]`}
      style={{ background: toneGradient(hex) }}
    />
  );
}

// Swatch interaktif: klik untuk copy hex.
function CloudSwatch({ swatch, size = "md" }: { swatch: Swatch; size?: "md" | "lg" }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    // clipboard API cuma ada di secure context (HTTPS/localhost) — fallback execCommand
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(swatch.hex).catch(() => {});
    } else {
      const ta = document.createElement("textarea");
      ta.value = swatch.hex;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };
  return (
    <button
      type="button"
      onClick={copy}
      title={`Copy ${swatch.hex}`}
      className="cloud-swatch group flex w-24 flex-col items-center gap-0.5 rounded-2xl p-2 outline-none transition hover:-translate-y-1 focus-visible:ring-2 focus-visible:ring-ungu-mimpi"
    >
      <ToneDot
        hex={swatch.hex}
        className={`${size === "lg" ? "h-16 w-16" : "h-12 w-12"} transition-transform group-hover:scale-110`}
      />
      <span className="mt-1 text-xs font-medium leading-tight">{swatch.name}</span>
      <span className="font-mono text-[10px] text-tinta/50">
        {copied ? "copied ✓" : swatch.hex}
      </span>
      {swatch.tag && (
        <span
          className={`rounded-full px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide ${
            swatch.tag === "day" ? "bg-langit/60 text-tinta/70" : "bg-tinta/80 text-awan"
          }`}
        >
          {swatch.tag}
        </span>
      )}
    </button>
  );
}

function SwatchRow({ label, swatches }: { label: string; swatches: Swatch[] }) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-tinta/70">{label}</h3>
      <div className="mt-1 flex flex-wrap gap-1">
        {swatches.map((s) => (
          <CloudSwatch key={s.hex} swatch={s} />
        ))}
      </div>
    </div>
  );
}

// Produk makeup real hasil shade-matching. data-no-export: gambar cross-origin
// bisa merusak render download PNG, jadi strip ini di-skip saat export.
function ProductStrip({ items }: { items?: Product[] }) {
  if (!items?.length) return null;
  return (
    <div data-no-export className="mt-3 grid grid-cols-3 gap-2">
      {items.map((p) => (
        <a
          key={p.link || p.name}
          href={p.link || undefined}
          target="_blank"
          rel="noreferrer"
          className="flex flex-col gap-1.5 rounded-2xl bg-white/80 p-2.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={p.image}
            alt={p.name}
            loading="lazy"
            className="h-20 w-full rounded-xl bg-white object-contain"
            onError={(e) => e.currentTarget.closest("a")?.remove()}
          />
          <span className="text-[10px] font-semibold uppercase tracking-wide text-tinta/50">
            {p.brand}
          </span>
          <span className="line-clamp-2 text-[11px] font-medium leading-tight">{p.name}</span>
          <span className="flex items-center gap-1.5 text-[10px] text-tinta/60">
            <span
              className="h-3 w-3 shrink-0 rounded-full border border-tinta/10"
              style={{ backgroundColor: p.shade.hex }}
            />
            {p.shade.name}
          </span>
        </a>
      ))}
    </div>
  );
}

// Foto real dari Pexels sebagai inspirasi warna.
function PhotoStrip({ items }: { items?: Photo[] }) {
  if (!items?.length) return null;
  return (
    <div data-no-export className="mt-3">
      <div className="grid grid-cols-2 gap-2">
        {items.map((p) => (
          <a key={p.id} href={p.link} target="_blank" rel="noreferrer" className="group">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={p.src}
              alt={p.alt}
              loading="lazy"
              className="h-36 w-full rounded-2xl object-cover shadow-sm transition group-hover:-translate-y-0.5 group-hover:shadow-md"
              onError={(e) => e.currentTarget.closest("a")?.remove()}
            />
          </a>
        ))}
      </div>
      <p className="mt-1.5 text-right text-[10px] text-tinta/40">
        Foto:{" "}
        {[...new Set(items.map((p) => `${p.photographer} (${p.source})`))].slice(0, 4).join(", ")}
      </p>
    </div>
  );
}

function ChipList({ items }: { items: string[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => (
        <span
          key={item}
          className="rounded-full bg-awan/80 px-3.5 py-1.5 text-sm font-medium shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]"
        >
          {item}
        </span>
      ))}
    </div>
  );
}

function TipList({ tips }: { tips: string[] }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {tips.map((tip) => (
        <li key={tip} className="flex gap-2 text-sm leading-relaxed text-tinta/75">
          <span className="mt-0.5 text-senja">✦</span>
          {tip}
        </li>
      ))}
    </ul>
  );
}

// Slider posisi karakteristik warna (cool↔warm, dst).
function Meter({
  label,
  left,
  right,
  value,
  gradient,
}: {
  label: string;
  left: string;
  right: string;
  value: number;
  gradient: string;
}) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-tinta/50">{label}</p>
      <div className="relative mt-1.5 h-2 rounded-full" style={{ background: gradient }}>
        <span
          className="absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full border-[3px] border-white bg-tinta shadow-md"
          style={{ left: `calc(${value * 100}% - 8px)` }}
        />
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-tinta/50">
        <span>{left}</span>
        <span>{right}</span>
      </div>
    </div>
  );
}

function Card({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="report-card rounded-3xl border border-kabut bg-white/55 p-6 shadow-[0_8px_40px_-12px_rgba(30,42,58,0.12)] backdrop-blur-md">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-tinta/50">{eyebrow}</p>
      <h2 className="mt-1 font-display text-2xl">{title}</h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}

const UNDERTONE_LABEL = { warm: "Warm (hangat)", cool: "Cool (dingin)", neutral: "Neutral" };
const CONTRAST_LABEL = { low: "Rendah", medium: "Medium", high: "Tinggi" };

export default function Report({
  result,
  photo,
  onReset,
}: {
  result: Analysis;
  photo: string;
  onReset: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [downloading, setDownloading] = useState(false);
  const [visuals, setVisuals] = useState<Visuals | null>(null);

  // Ambil produk & foto real; report tetap tampil duluan, visual menyusul.
  useEffect(() => {
    fetch("/api/visuals", { method: "POST", body: JSON.stringify(result) })
      .then((r) => (r.ok ? r.json() : null))
      .then(setVisuals)
      .catch(() => {});
  }, [result]);

  const download = async () => {
    if (!ref.current || downloading) return;
    setDownloading(true);
    try {
      const dataUrl = await toPng(ref.current, {
        pixelRatio: 2,
        style: {
          margin: "0",
          background: "linear-gradient(180deg, #b9d4f0 0%, #dcebf9 45%, #fbfdff 100%)",
        },
        filter: (node) => !(node instanceof HTMLElement && "noExport" in node.dataset),
      });
      const a = document.createElement("a");
      a.download = `colorimaji-${result.season}.png`;
      a.href = dataUrl;
      a.click();
    } finally {
      setDownloading(false);
    }
  };

  // Reveal report: kartu naik berurutan, lalu swatch mengembang satu-satu.
  useGSAP(
    () => {
      // ponytail: pakai fromTo (bukan from) — end-state eksplisit, aman dari
      // double-invoke StrictMode yang merekam state tersembunyi sebagai target
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      gsap.fromTo(
        ".report-card",
        { y: 48, autoAlpha: 0 },
        { y: 0, autoAlpha: 1, duration: 0.7, ease: "power3.out", stagger: 0.11 }
      );
      gsap.fromTo(
        ".cloud-swatch",
        { scale: 0.4, autoAlpha: 0, transformOrigin: "50% 50%" },
        {
          scale: 1,
          autoAlpha: 1,
          duration: 0.55,
          ease: "back.out(1.8)",
          delay: 0.35,
          stagger: { each: 0.02, from: "random" },
        }
      );
    },
    { scope: ref }
  );

  const m = result.makeup;

  return (
    <div ref={ref} className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 pb-24">
      {/* 1. Season card + karakteristik warna */}
      <section className="report-card relative overflow-hidden rounded-3xl border border-kabut bg-white/55 p-6 shadow-[0_8px_40px_-12px_rgba(30,42,58,0.12)] backdrop-blur-md">
        <div className="flex flex-col items-center gap-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photo}
            alt="Foto yang dianalisis"
            className="h-32 w-32 rounded-full border-4 border-awan object-cover shadow-lg"
          />
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-tinta/50">
              Season-mu
            </p>
            <h1 className="mt-1 font-display text-5xl leading-tight">{result.seasonLabel}</h1>
            <p className="mt-1 text-lg text-tinta/70">{result.subtype}</p>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-tinta/80">{result.summary}</p>
            <p className="mt-3 font-mono text-xs text-tinta/50">
              confidence {Math.round(result.confidence * 100)}%
            </p>
          </div>
        </div>
        <div className="mt-7 flex flex-col gap-4 rounded-2xl bg-awan/70 p-5">
          <Meter
            label="Suhu warna"
            left="Cool"
            right="Warm"
            value={result.characteristics.warmth}
            gradient="linear-gradient(90deg, #7fa8d9, #e4c49a, #d98a54)"
          />
          <Meter
            label="Kontras"
            left="Low"
            right="High"
            value={result.characteristics.contrast}
            gradient="linear-gradient(90deg, #e8e3da, #9d9487, #3b332a)"
          />
          <Meter
            label="Chroma"
            left="Soft"
            right="Bright"
            value={result.characteristics.chroma}
            gradient="linear-gradient(90deg, #c2b8ad, #d9a06b, #e86a2f)"
          />
        </div>
      </section>

      {/* 2. Analisis wajah */}
      <Card eyebrow="Analisis" title="Apa yang kami lihat">
        <dl className="grid grid-cols-2 gap-4">
          {[
            { label: "Skin tone", value: result.analysis.skinTone.name, hex: result.analysis.skinTone.hex },
            { label: "Undertone", value: UNDERTONE_LABEL[result.analysis.undertone] },
            { label: "Kontras", value: CONTRAST_LABEL[result.analysis.contrast] },
            { label: "Warna mata", value: result.analysis.eyeColor.name, hex: result.analysis.eyeColor.hex },
          ].map((item) => (
            <div key={item.label} className="rounded-2xl bg-awan/70 p-4">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-tinta/50">
                {item.label}
              </dt>
              <dd className="mt-1 flex items-center gap-2 text-sm font-medium">
                {item.hex && (
                  <span
                    className="inline-block h-4 w-4 shrink-0 rounded-full border border-tinta/10"
                    style={{ backgroundColor: item.hex }}
                  />
                )}
                {item.value}
              </dd>
            </div>
          ))}
        </dl>
      </Card>

      {/* 3. Palet utama */}
      <Card eyebrow="Palet utama" title="Warna terbaikmu">
        <div className="flex flex-wrap justify-center gap-1">
          {result.bestColors.map((s) => (
            <CloudSwatch key={s.hex} swatch={s} size="lg" />
          ))}
        </div>
      </Card>

      {/* 4. Warna dihindari */}
      <Card eyebrow="Hati-hati" title="Warna yang sebaiknya dihindari">
        <ul className="flex flex-col gap-3">
          {result.avoidColors.map((s) => (
            <li key={s.hex} className="flex items-center gap-4">
              <ToneDot hex={s.hex} className="h-10 w-10 shrink-0 opacity-70" />
              <div>
                <p className="text-sm font-medium">
                  {s.name} <span className="font-mono text-[10px] text-tinta/40">{s.hex}</span>
                </p>
                <p className="text-sm text-tinta/60">{s.reason}</p>
              </div>
            </li>
          ))}
        </ul>
      </Card>

      {/* 5. Makeup color guide */}
      <Card eyebrow="Makeup" title="Makeup color guide">
        <div className="mb-6">
          <h3 className="text-sm font-semibold text-tinta/70">Best makeup tone</h3>
          <div className="mt-2">
            <ChipList items={m.bestTone} />
          </div>
        </div>
        <div className="flex flex-col gap-6">
          <div>
            <SwatchRow label="Foundation / cushion" swatches={m.foundation} />
            <ProductStrip items={visuals?.products.foundation} />
          </div>
          <div>
            <SwatchRow label="Blush" swatches={m.blush} />
            <ProductStrip items={visuals?.products.blush} />
          </div>
          <SwatchRow label="Contour / bronzer" swatches={m.contour} />
          <SwatchRow label="Highlighter" swatches={m.highlighter} />
          <div>
            <SwatchRow label="Lip color" swatches={m.lip} />
            <ProductStrip items={visuals?.products.lip} />
          </div>
          <div>
            <SwatchRow label="Eyeshadow" swatches={m.eyeshadow} />
            <ProductStrip items={visuals?.products.eyeshadow} />
          </div>
          <SwatchRow label="Eyeliner" swatches={m.eyeliner} />
          <SwatchRow label="Mascara" swatches={m.mascara} />
        </div>
      </Card>

      {/* 6. Accessories color guide */}
      <Card eyebrow="Aksesoris" title="Accessories color guide">
        <h3 className="text-sm font-semibold text-tinta/70">Best metal</h3>
        <div className="mt-2 flex flex-wrap gap-3">
          {(
            [
              ["gold", "#d4af37", "#f5e2a8"],
              ["rose gold", "#b76e79", "#eec9cd"],
              ["silver", "#a8adb4", "#e3e6e9"],
            ] as const
          ).map(([metal, from, to]) => {
            const best = result.metals.best === metal;
            return (
              <div
                key={metal}
                className={`flex items-center gap-3 rounded-full py-2 pl-2 pr-5 ${
                  best ? "bg-awan ring-2 ring-senja" : "bg-awan/60 opacity-60"
                }`}
              >
                <span
                  className="h-8 w-8 rounded-full"
                  style={{ background: `radial-gradient(circle at 30% 30%, ${to}, ${from})` }}
                />
                <span className="text-sm font-medium capitalize">{metal}</span>
                {best && (
                  <span className="rounded-full bg-senja px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-tinta">
                    best match
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-sm leading-relaxed text-tinta/70">{result.metals.notes}</p>
        <div className="mt-6">
          <SwatchRow label="Best accent colors" swatches={result.accessories.accentColors} />
        </div>
        <div className="mt-6">
          <h3 className="text-sm font-semibold text-tinta/70">Best accessories</h3>
          <div className="mt-2">
            <ChipList items={result.accessories.bestItems} />
          </div>
        </div>
      </Card>

      {/* 7. Glasses recommendation */}
      <Card eyebrow="Kacamata" title="Glasses recommendation">
        <SwatchRow label="Best frame colors" swatches={result.glasses.frameColors} />
        <div className="mt-6">
          <h3 className="text-sm font-semibold text-tinta/70">Best frame shapes</h3>
          <div className="mt-2">
            <ChipList items={result.glasses.frameShapes} />
          </div>
        </div>
        <div className="mt-6">
          <h3 className="text-sm font-semibold text-tinta/70">Tips</h3>
          <div className="mt-2">
            <TipList tips={result.glasses.tips} />
          </div>
        </div>
        <PhotoStrip items={visuals?.photos.glasses} />
      </Card>

      {/* 8. Hijab recommendation */}
      <Card eyebrow="Hijab" title="Hijab color recommendation">
        <SwatchRow label="Best colors" swatches={result.hijab.bestColors} />
        <div className="mt-6">
          <h3 className="text-sm font-semibold text-tinta/70">Hindari</h3>
          <div className="mt-2 flex flex-wrap gap-3">
            {result.hijab.avoid.map((s) => (
              <div key={s.hex} className="flex items-center gap-2 opacity-70">
                <ToneDot hex={s.hex} className="h-6 w-6" />
                <span className="text-sm">{s.name}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="mt-6">
          <h3 className="text-sm font-semibold text-tinta/70">Tips</h3>
          <div className="mt-2">
            <TipList tips={result.hijab.tips} />
          </div>
        </div>
        <PhotoStrip items={visuals?.photos.hijab} />
      </Card>

      {/* 9. Jewelry recommendation */}
      <Card eyebrow="Perhiasan" title="Jewelry recommendation">
        <h3 className="text-sm font-semibold text-tinta/70">Best styles</h3>
        <div className="mt-2">
          <ChipList items={result.jewelry.styles} />
        </div>
        <p className="mt-4 text-sm leading-relaxed text-tinta/70">
          <span className="font-semibold">Ukuran: </span>
          {result.jewelry.size}
        </p>
        <div className="mt-4">
          <h3 className="text-sm font-semibold text-tinta/70">Hindari</h3>
          <div className="mt-2">
            <TipList tips={result.jewelry.avoid} />
          </div>
        </div>
        <PhotoStrip items={visuals?.photos.jewelry} />
      </Card>

      {/* 10. Outfit combos */}
      <Card eyebrow="Outfit" title="Outfit color combination">
        <div className="grid gap-4">
          {result.outfits.map((o) => (
            <div key={o.title} className="rounded-2xl bg-awan/70 p-4">
              <div className="flex h-20 overflow-hidden rounded-xl">
                {o.colors.map((c) => (
                  <span key={c.hex} className="flex-1" style={{ backgroundColor: c.hex }} />
                ))}
              </div>
              <p className="mt-3 text-sm font-semibold">{o.title}</p>
              <p className="mt-1 font-mono text-[10px] leading-relaxed text-tinta/50">
                {o.colors.map((c) => c.name).join(" · ")}
              </p>
            </div>
          ))}
        </div>
        <div className="mt-6">
          <h3 className="text-sm font-semibold text-tinta/70">Style & pattern</h3>
          <div className="mt-2">
            <ChipList items={[...result.style.fits, ...result.style.patterns]} />
          </div>
        </div>
        <PhotoStrip items={visuals?.photos.outfit} />
      </Card>

      {/* 11. Neutrals */}
      <Card eyebrow="Basics" title="Neutrals & tas yang aman">
        <div className="flex flex-wrap gap-1">
          {result.neutrals.map((s) => (
            <CloudSwatch key={s.hex} swatch={s} />
          ))}
        </div>
      </Card>

      <div data-no-export className="mt-2 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={download}
          disabled={downloading}
          className="rounded-full bg-tinta px-8 py-3 text-sm font-semibold text-awan shadow-lg transition hover:bg-tinta/85 focus-visible:ring-2 focus-visible:ring-ungu-mimpi disabled:opacity-60"
        >
          {downloading ? "Menyiapkan…" : "Download report"}
        </button>
        <button
          type="button"
          onClick={onReset}
          className="rounded-full border border-tinta/20 bg-white/60 px-8 py-3 text-sm font-semibold backdrop-blur-md transition hover:bg-white/80 focus-visible:ring-2 focus-visible:ring-ungu-mimpi"
        >
          Analisis foto lain
        </button>
      </div>
    </div>
  );
}
