// Helper warna murni (tanpa dependensi framework): mencocokkan foto stock ke
// warna rekomendasi (hueWord/photoColorScore) DAN mengukur warna kulit/mata dari
// piksel wajah untuk analisis (LAB/ITA/undertone). Dites di scripts/color.check.mts.

export function rgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

export type Hsl = { h: number; s: number; l: number };

export function hsl(hex: string): Hsl | null {
  const c = rgb(hex);
  if (!c) return null;
  const [r, g, b] = c.map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const s = max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (max !== min) {
    if (max === r) h = 60 * (((g - b) / (max - min)) % 6);
    else if (max === g) h = 60 * ((b - r) / (max - min) + 2);
    else h = 60 * ((r - g) / (max - min) + 4);
  }
  if (h < 0) h += 360;
  return { h, s, l };
}

// Kata warna natural untuk DISUNTIKKAN ke query pencarian foto ("pink hijab").
// Ini kunci poin "foto harus sewarna rekomendasi": subjek foto jadi benar
// on-color, bukan sekadar rata-rata piksel yang kebetulan mirip.
export function hueWord(hex: string): string | undefined {
  const c = hsl(hex);
  if (!c) return undefined;
  const { h, s, l } = c;
  if (s < 0.12) return l > 0.82 ? "white" : l < 0.18 ? "black" : "gray";
  // coklat = oranye/tan yang cukup gelap (tidak ada hue "brown" di roda warna)
  if (h >= 10 && h < 40 && l < 0.62) return "brown";
  if (h < 15 || h >= 345) return "red";
  if (h < 45) return "orange";
  if (h < 65) return l < 0.42 ? "green" : "yellow"; // kuning gelap = olive → green
  if (h < 170) return "green";
  if (h < 200) return "teal";
  if (h < 255) return "blue";
  if (h < 290) return "purple";
  return "pink";
}

// Skor kesesuaian warna rata-rata foto (avg) terhadap warna target.
// Lebih kecil = lebih cocok. Untuk ranking, bukan filter keras (hindari hasil kosong).
export function photoColorScore(avg: string | undefined, target: string): number {
  if (!avg) return 1e9;
  const a = hsl(avg);
  const t = hsl(target);
  if (!a || !t) return 1e9;
  // Target netral (cream/beige/abu): hue tak bermakna → cocokkan lewat kecerahan.
  if (t.s < 0.18) return Math.abs(a.l - t.l) * 200;
  let dh = Math.abs(a.h - t.h);
  if (dh > 180) dh = 360 - dh; // jarak hue melingkar 0..180
  // Foto keabu-abuan tak bisa mewakili target berwarna → beri penalti.
  const satPenalty = (1 - a.s) * 140;
  return dh + satPenalty;
}

// ─────────────────────────────────────────────────────────────────────────────
// Pengukuran warna kulit/mata dari piksel wajah (Opsi B — measured anchors).
// Semua fungsi murni; sampling piksel + face-detection ada di lib/faceAnchors.ts.
// ─────────────────────────────────────────────────────────────────────────────

export type RGB = [number, number, number];
export type Lab = { L: number; a: number; b: number };

export function toHex([r, g, b]: RGB): string {
  const h = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}

// sRGB (0..255) → CIELAB (D65). Basis semua metrik di bawah.
export function rgbToLab([r, g, b]: RGB): Lab {
  const lin = (u: number) => {
    u /= 255;
    return u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4;
  };
  const R = lin(r), G = lin(g), B = lin(b);
  let X = R * 0.4124 + G * 0.3576 + B * 0.1805;
  let Y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  let Z = R * 0.0193 + G * 0.1192 + B * 0.9505;
  X /= 0.95047; Z /= 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(X), fy = f(Y), fz = f(Z);
  return { L: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
}

// Individual Typology Angle (Chardon 1991): sudut di bidang (L*,b*).
// Makin besar = kulit makin terang. Andal untuk DEPTH/subtype.
export function ita(L: number, b: number): number {
  return (Math.atan2(L - 50, b) * 180) / Math.PI;
}

export type Depth = "very light" | "light" | "intermediate" | "tan" | "brown" | "dark";
export function depthFromIta(v: number): Depth {
  if (v > 55) return "very light";
  if (v > 41) return "light";
  if (v > 28) return "intermediate";
  if (v > 10) return "tan";
  if (v > -30) return "brown";
  return "dark";
}

export type Undertone = "warm" | "neutral" | "cool";
// Kulit selalu di kuadran oranye (a>0,b>0). Undertone = arah hue di bidang a*b*:
// makin ke kuning (hue tinggi) = warm; makin ke merah (hue rendah) = cool-lean.
// DEPTH-AWARE: kulit lebih gelap (ITA rendah) secara alami mengukur hue lebih
// rendah tanpa benar-benar cool — geser ambang turun agar tak salah label "cool"
// pada deep skin (hue yang sama = cool pada kulit terang, tapi neutral/warm pada gelap).
export function undertoneFromLab(a: number, b: number, ita = 50): { undertone: Undertone; hue: number } {
  const hue = (Math.atan2(b, a) * 180) / Math.PI;
  const adj = Math.max(0, (40 - ita) * 0.25);
  const undertone: Undertone = hue > 57 - adj ? "warm" : hue < 50 - adj ? "cool" : "neutral";
  return { undertone, hue };
}

// White-patch WB: sklera seharusnya netral. Hitung gain per-channel yang membuat
// sampel sklera jadi abu-abu, di-clamp supaya sampel jelek tak overcorrect.
export function whiteBalanceGains([r, g, b]: RGB): RGB {
  const mean = (r + g + b) / 3;
  const clamp = (x: number) => Math.max(0.7, Math.min(1.4, x));
  return [clamp(mean / (r || 1)), clamp(mean / (g || 1)), clamp(mean / (b || 1))];
}

export function applyGains([r, g, b]: RGB, [gr, gg, gb]: RGB): RGB {
  const c = (x: number) => Math.max(0, Math.min(255, Math.round(x)));
  return [c(r * gr), c(g * gg), c(b * gb)];
}

// Kontras kulit vs fitur tergelap (rambut/alis) di sumbu L*.
export function contrastLevel(Lskin: number, Lfeature: number): "low" | "medium" | "high" {
  const d = Math.abs(Lskin - Lfeature);
  return d < 18 ? "low" : d > 38 ? "high" : "medium";
}
