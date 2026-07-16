"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import Clouds, { CloudShape } from "@/components/Clouds";
import Report from "@/components/Report";
import type { Analysis, FaceAnchors } from "@/lib/analysis";

// Kecilkan foto di client (max 1024px, JPEG) sebelum dikirim ke analis.
function toCompressedDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, 1024 / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Format foto ini tidak didukung browser — coba JPG atau PNG."));
    };
    img.src = url;
  });
}

gsap.registerPlugin(useGSAP);

// Ukur anchor wajah dari data URL. Lazy-import face-api; null kalau apa pun gagal.
async function measureAnchors(dataUrl: string) {
  try {
    const { computeAnchors } = await import("@/lib/faceAnchors");
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    return await computeAnchors(img);
  } catch {
    return null;
  }
}

type Phase = "idle" | "analyzing" | "result";

const ANALYZING_COPY = [
  "Membaca undertone kulitmu…",
  "Mencocokkan season-mu…",
  "Meracik palet warnamu…",
];

// Label Indonesia untuk fakta terukur (Opsi B) yang ditampilkan saat analyzing.
const UNDERTONE_ID: Record<string, string> = { warm: "Hangat", cool: "Dingin", neutral: "Netral" };
const DEPTH_ID: Record<string, string> = {
  "very light": "Sangat terang", light: "Terang", intermediate: "Medium",
  tan: "Sawo matang", brown: "Coklat", dark: "Gelap",
};

// Foto real dari fotografer Indonesia di Pexels; nama & cerita ilustratif.
const TESTIMONIALS = [
  { src: "https://images.pexels.com/photos/6682470/pexels-photo-6682470.jpeg?auto=compress&cs=tinysrgb&h=500", name: "Nadira", season: "Bright Spring", dot: "#f4a259", h: "h-64", quote: "Selama ini ngerasa pucat pakai pastel — ternyata aku butuh warna cerah. Se-akurat itu." },
  { src: "https://images.pexels.com/photos/32191632/pexels-photo-32191632.jpeg?auto=compress&cs=tinysrgb&h=500", name: "Rahma", season: "Warm Autumn", dot: "#c96f4a", h: "h-80", quote: "Terracotta yang katanya “warna kamu banget” beneran bikin muka lebih hidup." },
  { src: "https://images.pexels.com/photos/3153297/pexels-photo-3153297.jpeg?auto=compress&cs=tinysrgb&h=500", name: "Dinda", season: "Deep Autumn", dot: "#8c5a2b", h: "h-72", quote: "Akhirnya tahu kenapa gold lebih cocok di aku daripada silver." },
  { src: "https://images.pexels.com/photos/19291857/pexels-photo-19291857.jpeg?auto=compress&cs=tinysrgb&h=500", name: "Salsa", season: "Soft Summer", dot: "#a8bcd0", h: "h-64", quote: "Rekomendasi warna hijabnya langsung aku screenshot buat belanja." },
  { src: "https://images.pexels.com/photos/17877413/pexels-photo-17877413.jpeg?auto=compress&cs=tinysrgb&h=500", name: "Alya", season: "True Summer", dot: "#7fa8d9", h: "h-80", quote: "Report-nya detail sampai shade lipstik. Berasa konsultasi beneran." },
  { src: "https://images.pexels.com/photos/38203900/pexels-photo-38203900.jpeg?auto=compress&cs=tinysrgb&h=500", name: "Putri", season: "Light Spring", dot: "#f2c9a0", h: "h-64", quote: "Foto OOTD iseng, hasilnya malah jadi panduan belanja lebaran." },
  { src: "https://images.pexels.com/photos/34414153/pexels-photo-34414153.jpeg?auto=compress&cs=tinysrgb&h=500", name: "Laras", season: "Soft Autumn", dot: "#b09680", h: "h-72", quote: "Kombinasi outfit-nya kepake terus, tinggal contek." },
  { src: "https://images.pexels.com/photos/15478731/pexels-photo-15478731.jpeg?auto=compress&cs=tinysrgb&h=500", name: "Intan", season: "Bright Winter", dot: "#2b4c9b", h: "h-64", quote: "Daftar warna “hindari”-nya tepat semua — itu yang selama ini bikin kusam." },
];

export default function Home() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [photo, setPhoto] = useState<string>("");
  const [result, setResult] = useState<Analysis | null>(null);
  const [anchors, setAnchors] = useState<FaceAnchors | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [copyIdx, setCopyIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (phase !== "analyzing") return;
    const t = setInterval(() => setCopyIdx((i) => (i + 1) % ANALYZING_COPY.length), 1800);
    return () => clearInterval(t);
  }, [phase]);

  // Load sequence hero: headline naik dari mask, dropzone mengambang masuk, lalu float pelan.
  useGSAP(
    () => {
      if (phase !== "idle") return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      // ponytail: fromTo di semua step — from() yang belum sempat start bisa
      // ke-kill di dev/StrictMode dan ninggalin elemen stuck hidden
      gsap
        .timeline({ defaults: { ease: "power3.out" } })
        .fromTo(".hero-line", { yPercent: 115 }, { yPercent: 0, duration: 0.9, stagger: 0.14 })
        .fromTo(".hero-sub", { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.7 }, "-=0.45")
        .fromTo(
          ".hero-drop",
          { autoAlpha: 0, y: 44, scale: 0.95 },
          { autoAlpha: 1, y: 0, scale: 1, duration: 0.8, ease: "back.out(1.3)" },
          "-=0.35"
        )
        .fromTo(".hero-privacy", { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.6 }, "-=0.2")
        .to(".hero-drop", {
          y: -8,
          duration: 3,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
        });

      // Failsafe: kalau rAF tak jalan (tab di-render hidden / di-load di background),
      // tween di atas menaruh state 'from' (hidden) tapi tak pernah maju → dropzone
      // stuck tak terlihat. Setelah durasi intro, paksa elemen ke keadaan terlihat.
      const failsafe = setTimeout(() => {
        gsap.set([".hero-line", ".hero-sub", ".hero-drop", ".hero-privacy"], {
          autoAlpha: 1, yPercent: 0, y: 0, scale: 1,
        });
      }, 1600);
      return () => clearTimeout(failsafe);
    },
    { scope: mainRef, dependencies: [phase], revertOnUpdate: true }
  );

  // Analyzing: awan pulse mengelilingi foto + foto bob pelan.
  useGSAP(
    () => {
      if (phase !== "analyzing") return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      gsap.fromTo(
        ".analyzing-photo",
        { scale: 0.6, autoAlpha: 0 },
        { scale: 1, autoAlpha: 1, duration: 0.7, ease: "back.out(1.6)" }
      );
      gsap.to(".analyzing-photo", { y: -10, duration: 2.2, repeat: -1, yoyo: true, ease: "sine.inOut" });
      gsap.utils.toArray<HTMLElement>(".analyzing-cloud").forEach((el, i) => {
        gsap.to(el, {
          scale: 1.15,
          duration: 1.6,
          delay: i * 0.5,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
          transformOrigin: "50% 50%",
        });
      });
    },
    { scope: mainRef, dependencies: [phase], revertOnUpdate: true }
  );

  // Crossfade copy analyzing tiap ganti kalimat.
  useGSAP(
    () => {
      if (phase !== "analyzing") return;
      gsap.fromTo(
        ".analyzing-copy",
        { autoAlpha: 0, y: 10 },
        { autoAlpha: 1, y: 0, duration: 0.5, ease: "power2.out" }
      );
    },
    { scope: mainRef, dependencies: [copyIdx, phase] }
  );

  // Analisis dari data URL foto — dipakai handleFile & tombol "Coba lagi".
  const runAnalysis = (dataUrl: string) => {
    setPhoto(dataUrl);
    setPhase("analyzing");
    setCopyIdx(0);
    setUploadError("");
    setAnchors(null);
    (async () => {
      // Ukur warna dari wajah (Opsi B). Apa pun yang gagal → null → server
      // pakai jalur pure-LLM. face-api di-import di sini agar lazy.
      const anchors = await measureAnchors(dataUrl);
      setAnchors(anchors); // tampilkan fakta terukur instan sementara LLM meracik palet
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: dataUrl, anchors }),
      });
      const json = await res.json();
      if (!res.ok || json.error) {
        throw new Error(json.message ?? "Analisis gagal — coba lagi sebentar lagi.");
      }
      setResult(json as Analysis);
      setPhase("result");
    })().catch((e: Error) => {
      setUploadError(e.message);
      setPhase("idle");
    });
  };

  const handleFile = (file: File | undefined) => {
    if (!file) {
      setUploadError("Fotonya tidak terbaca — coba klik “pilih file”, atau drag dari Finder (bukan dari aplikasi Photos).");
      return;
    }
    if (!file.type.startsWith("image/")) {
      setUploadError("File itu bukan gambar — pakai JPG, PNG, atau WebP ya.");
      return;
    }
    setUploadError("");
    toCompressedDataUrl(file)
      .then(runAnalysis)
      .catch((e: Error) => {
        setUploadError(e.message);
        setPhase("idle");
      });
  };

  const reset = () => {
    setPhase("idle");
    setPhoto("");
    setResult(null);
    setAnchors(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  return (
    <main ref={mainRef} className="relative min-h-screen">
      <Clouds />

      {/* force mobile: seluruh app hidup di kolom selebar HP, langit tetap full-bleed */}
      <div className="relative mx-auto w-full max-w-[430px]">
        <header className="sticky top-3 z-20 mx-3 flex items-center justify-between rounded-full border border-white/70 bg-white/40 px-5 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_8px_24px_-16px_rgba(30,42,58,0.35)] backdrop-blur-xl">
          <button type="button" onClick={reset} className="font-display text-xl tracking-tight">
            Color<em className="text-tinta/70">Imaji</em>
          </button>
          <span className="text-[11px] text-tinta/50">personal color analysis</span>
        </header>

      {phase === "idle" && (
        <section className="relative mx-auto flex min-h-[80vh] max-w-2xl flex-col items-center justify-center gap-10 px-4 text-center">
          <div>
            <h1 className="font-display text-5xl leading-[1.08]">
              <span className="block overflow-hidden pb-1">
                <span className="hero-line block">Warna-mu ada</span>
              </span>
              <span className="block overflow-hidden pb-2">
                <span className="hero-line block">
                  di <em>imajinasimu</em>
                </span>
              </span>
            </h1>
            <p className="hero-sub mx-auto mt-5 max-w-md text-lg text-tinta/70">
              Upload selfie atau foto OOTD-mu — ColorImaji meracik season, palet warna, makeup,
              dan kombinasi outfit yang paling cocok untukmu.
            </p>
          </div>

          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleFile(e.dataTransfer.files[0]);
            }}
            className={`hero-drop flex w-full max-w-md cursor-pointer flex-col items-center gap-3 rounded-[2rem] border p-10 shadow-[0_20px_60px_-20px_rgba(30,42,58,0.25)] backdrop-blur-md transition focus-within:ring-2 focus-within:ring-ungu-mimpi ${
              dragging
                ? "border-ungu-mimpi bg-white/75"
                : "border-white/70 bg-white/50 hover:bg-white/65"
            }`}
          >
            <CloudShape className="w-24 text-langit drop-shadow-sm" />
            <span className="text-base font-semibold">
              Tarik fotomu ke sini, atau <span className="underline decoration-senja decoration-2 underline-offset-4">pilih file</span>
            </span>
            <span className="text-sm text-tinta/60">
              Selfie dengan cahaya alami memberi hasil paling akurat
            </span>
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
          </label>

          {/* Kamera langsung (mobile). Dropzone di atas tetap untuk galeri/OOTD. */}
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/70 bg-white/50 px-5 py-2.5 text-sm font-semibold backdrop-blur-md transition hover:bg-white/70 focus-within:ring-2 focus-within:ring-ungu-mimpi">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M4 8h3l1.5-2h7L17 8h3v11H4z" strokeLinejoin="round" />
              <circle cx="12" cy="13" r="3.2" />
            </svg>
            Ambil selfie
            <input
              type="file"
              accept="image/*"
              capture="user"
              className="sr-only"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
          </label>

          {uploadError && (
            <div
              role="alert"
              className="flex max-w-md flex-col items-center gap-3 rounded-2xl border border-senja bg-white/70 px-4 py-3 text-sm text-tinta backdrop-blur-md"
            >
              <p className="m-0">{uploadError}</p>
              {photo && (
                <button
                  type="button"
                  onClick={() => runAnalysis(photo)}
                  className="rounded-full bg-tinta px-5 py-2 text-xs font-semibold text-awan shadow transition hover:bg-tinta/85 focus-visible:ring-2 focus-visible:ring-ungu-mimpi"
                >
                  Coba lagi dengan foto yang sama
                </button>
              )}
            </div>
          )}

          <p className="hero-privacy text-xs text-tinta/50">
            Fotomu tidak disimpan di mana pun — dianalisis, lalu dilupakan.
          </p>

          <a
            href="#cara"
            className="hero-privacy -mt-4 text-xs font-medium text-tinta/60 underline decoration-langit decoration-2 underline-offset-4"
          >
            Belum yakin? Lihat cara pakainya ↓
          </a>
        </section>
      )}

      {phase === "idle" && (
        <section id="cara" className="relative flex flex-col gap-6 px-4 pb-24 pt-8">
          {/* Transformasi: selfie → report */}
          <div className="pt-4 text-center">
            <h2 className="font-display text-3xl leading-snug">
              Satu selfie, langsung tahu warna
              <br />
              yang bikin kamu <em>bersinar</em>
            </h2>
            <p className="mx-auto mt-3 max-w-sm text-sm text-tinta/65">
              Setara konsultasi personal color — gratis, 1–2 menit, tanpa daftar akun.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="grid w-36 shrink-0 grid-cols-2 gap-2">
              {[
                "https://images.pexels.com/photos/8357251/pexels-photo-8357251.jpeg?auto=compress&cs=tinysrgb&h=250",
                "https://images.pexels.com/photos/17103361/pexels-photo-17103361.jpeg?auto=compress&cs=tinysrgb&h=250",
                "https://images.pexels.com/photos/10206574/pexels-photo-10206574.jpeg?auto=compress&cs=tinysrgb&h=250",
                "https://images.pexels.com/photos/6666618/pexels-photo-6666618.jpeg?auto=compress&cs=tinysrgb&h=250",
              ].map((src, i) => (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  key={src}
                  src={src}
                  alt="Contoh selfie"
                  loading="lazy"
                  className={`h-[4.5rem] w-full rounded-xl object-cover shadow-sm ${i % 2 ? "rotate-1" : "-rotate-1"}`}
                />
              ))}
            </div>

            <svg viewBox="0 0 40 24" className="w-9 shrink-0 text-tinta/70" aria-hidden>
              <path
                d="M2 16 C 14 22, 24 18, 34 10 M34 10 l-7 0 M34 10 l-2 7"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </svg>

            <div className="relative flex-1 overflow-hidden rounded-2xl border border-kabut bg-white/70 p-4 shadow-[0_16px_40px_-16px_rgba(30,42,58,0.35)] backdrop-blur-md">
              <span className="absolute right-2 top-2 rounded-full bg-senja px-2 py-0.5 text-[8px] font-bold uppercase tracking-wide text-tinta">
                ColorImaji report
              </span>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-tinta/50">
                Season-mu
              </p>
              <p className="font-display text-xl leading-tight">Warm Autumn</p>
              <div className="mt-2 flex gap-1">
                {["#c96f4a", "#c19a6b", "#7a7a45", "#d4a437", "#317873", "#b3502a"].map((hex) => (
                  <span
                    key={hex}
                    className="h-5 w-5 rounded-full shadow-[inset_0_-2px_4px_rgba(30,42,58,0.2)]"
                    style={{ background: `radial-gradient(circle at 32% 28%, color-mix(in srgb, ${hex} 60%, white), ${hex} 72%)` }}
                  />
                ))}
              </div>
              <p className="mt-2.5 text-[10px] leading-relaxed text-tinta/60">
                + makeup · hijab · outfit · aksesoris
              </p>
              <p className="mt-1 font-mono text-[9px] text-tinta/45">confidence 86%</p>
            </div>
          </div>

          <p className="text-center text-xs text-tinta/55">
            Biar makin akurat: cahaya alami dari depan, tanpa filter, wajah terlihat jelas.
            Hindari backlight & lampu kuning.
          </p>

          {/* Yang kamu dapat */}
          <div className="rounded-3xl border border-kabut bg-white/55 p-6 shadow-[0_8px_40px_-12px_rgba(30,42,58,0.12)] backdrop-blur-md">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-tinta/50">
              Hasil analisis
            </p>
            <h2 className="mt-1 font-display text-2xl">Yang kamu dapat</h2>
            <div className="mt-5 flex flex-wrap gap-2">
              {[
                "Season-mu",
                "12 warna terbaik",
                "Warna yang dihindari",
                "Makeup color guide",
                "Warna hijab",
                "Kombinasi outfit",
                "Aksesoris & metal",
                "Rekomendasi kacamata",
                "Report siap download",
              ].map((item) => (
                <span
                  key={item}
                  className="rounded-full bg-awan/80 px-3.5 py-1.5 text-sm font-medium shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]"
                >
                  {item}
                </span>
              ))}
            </div>
            <p className="mt-5 text-sm text-tinta/60">
              Gratis, tanpa daftar akun.{" "}
              <a href="#" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="font-semibold underline decoration-senja decoration-2 underline-offset-4">
                Upload fotomu sekarang
              </a>
            </p>
          </div>

          {/* Cerita mereka — masonry grid (data testing) */}
          <div className="pt-2">
            <div className="flex items-center justify-center gap-2">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-tinta/50">
                Cerita mereka
              </p>
              <span className="rounded-full bg-senja/40 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-tinta/80">
                data testing
              </span>
            </div>
            <h2 className="mt-1 text-center font-display text-2xl">
              Sudah nemu <em>warnanya</em>
            </h2>
            <p className="mx-auto mt-2 max-w-xs text-center text-xs text-tinta/55">
              Bagian ini masih contoh tampilan — nama dan ceritanya bukan review asli.
            </p>
            <div className="mt-5 columns-2 gap-3">
              {TESTIMONIALS.map((t) => (
                <figure
                  key={t.name}
                  className="relative mb-3 break-inside-avoid overflow-hidden rounded-2xl shadow-[0_8px_30px_-12px_rgba(30,42,58,0.35)] transition hover:-translate-y-1"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={t.src} alt={`${t.name} — ${t.season}`} loading="lazy" className={`${t.h} w-full object-cover`} />
                  <span className="absolute left-2 top-2 rounded-full bg-white/25 px-2 py-0.5 text-[8px] font-bold uppercase tracking-wide text-white backdrop-blur-sm">
                    testing
                  </span>
                  <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-tinta/85 via-tinta/45 to-transparent p-3 pt-8 text-left">
                    <blockquote className="text-[11px] leading-snug text-awan/95">
                      “{t.quote}”
                    </blockquote>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-awan">{t.name}</span>
                      <span className="flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-[9px] font-medium text-awan backdrop-blur-sm">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: t.dot }} />
                        {t.season}
                      </span>
                    </div>
                  </figcaption>
                </figure>
              ))}
            </div>
            <p className="mt-2 text-center text-[10px] text-tinta/40">
              Foto oleh fotografer Indonesia di Pexels · seluruh nama & cerita adalah data testing
            </p>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="mx-auto mt-6 block rounded-full bg-tinta px-8 py-3 text-sm font-semibold text-awan shadow-lg transition hover:bg-tinta/85 focus-visible:ring-2 focus-visible:ring-ungu-mimpi"
            >
              Temukan warnamu — gratis
            </button>
          </div>
        </section>
      )}

      {phase === "analyzing" && (
        <section className="relative mx-auto flex min-h-[80vh] max-w-md flex-col items-center justify-center gap-8 px-4 text-center">
          <div className="analyzing-photo relative">
            <CloudShape className="analyzing-cloud absolute -left-14 -top-8 w-28 text-white drop-shadow" />
            <CloudShape className="analyzing-cloud absolute -bottom-6 -right-16 w-32 text-white drop-shadow" />
            <CloudShape className="analyzing-cloud absolute -right-10 -top-12 w-20 text-white/80" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photo}
              alt="Fotomu sedang dianalisis"
              className="h-44 w-44 rounded-full border-4 border-awan object-cover shadow-xl"
            />
          </div>
          <p aria-live="polite" className="analyzing-copy font-display text-2xl">
            {ANALYZING_COPY[copyIdx]}
          </p>
          <p className="-mt-4 text-xs text-tinta/50">
            Analisis mendalam oleh AI — biasanya 1–2 menit
          </p>

          {/* Fakta terukur dari wajah muncul instan (~1–2s), jauh sebelum palet siap. */}
          {anchors && (
            <div className="w-full max-w-sm rounded-3xl border border-kabut bg-white/60 p-5 text-left shadow-[0_8px_40px_-12px_rgba(30,42,58,0.14)] backdrop-blur-md">
              <p className="text-center text-[11px] font-semibold uppercase tracking-[0.16em] text-tinta/50">
                Sudah terbaca dari wajahmu
              </p>
              <dl className="mt-4 grid grid-cols-2 gap-3">
                <div className="flex items-center gap-2.5 rounded-2xl bg-awan/70 p-3">
                  <span
                    className="h-8 w-8 shrink-0 rounded-full shadow-[inset_0_-2px_5px_rgba(30,42,58,0.2)]"
                    style={{ background: `radial-gradient(circle at 32% 28%, color-mix(in srgb, ${anchors.skin.hex} 60%, white), ${anchors.skin.hex} 72%)` }}
                  />
                  <div>
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-tinta/50">Skin tone</dt>
                    <dd className="font-mono text-[11px] text-tinta/70">{anchors.skin.hex}</dd>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 rounded-2xl bg-awan/70 p-3">
                  <span
                    className="h-8 w-8 shrink-0 rounded-full shadow-[inset_0_-2px_5px_rgba(30,42,58,0.2)]"
                    style={{ background: `radial-gradient(circle at 32% 28%, color-mix(in srgb, ${anchors.eyeHex} 55%, white), ${anchors.eyeHex} 72%)` }}
                  />
                  <div>
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-tinta/50">Warna mata</dt>
                    <dd className="font-mono text-[11px] text-tinta/70">{anchors.eyeHex}</dd>
                  </div>
                </div>
                <div className="rounded-2xl bg-awan/70 p-3">
                  <dt className="text-[10px] font-semibold uppercase tracking-wide text-tinta/50">Undertone</dt>
                  <dd className="text-sm font-medium">{UNDERTONE_ID[anchors.undertone] ?? anchors.undertone}</dd>
                </div>
                <div className="rounded-2xl bg-awan/70 p-3">
                  <dt className="text-[10px] font-semibold uppercase tracking-wide text-tinta/50">Kedalaman</dt>
                  <dd className="text-sm font-medium">{DEPTH_ID[anchors.depth] ?? anchors.depth}</dd>
                </div>
              </dl>
              <p className="mt-3 text-center text-[11px] text-tinta/55">
                …sekarang meracik palet lengkapmu dari sini.
              </p>
            </div>
          )}
        </section>
      )}

        {phase === "result" && result && (
          <div className="relative pt-4">
            <Report result={result} photo={photo} onReset={reset} />
          </div>
        )}
      </div>
    </main>
  );
}
