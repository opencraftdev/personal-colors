// CLIENT-ONLY. Ukur warna kulit/mata dari piksel wajah (Opsi B).
// face-api.js (68 landmark) → sample pipi/dahi/sklera/iris/alis → koreksi
// white-balance → LAB/ITA/undertone. Semua di-wrap try/catch: gagal = null
// → page.tsx fallback ke jalur pure-LLM.

import type { FaceAnchors } from "@/lib/analysis";
import {
  rgbToLab, ita, depthFromIta, undertoneFromLab,
  applyGains, contrastLevel, toHex, type RGB,
} from "@/lib/color";

// face-api di-import dinamis supaya tfjs tidak masuk bundle awal.
type FaceApi = typeof import("@vladmandic/face-api");
let apiPromise: Promise<FaceApi> | null = null;
async function loadApi(): Promise<FaceApi> {
  if (!apiPromise) {
    apiPromise = (async () => {
      const faceapi = await import("@vladmandic/face-api");
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri("/models"),
        faceapi.nets.faceLandmark68Net.loadFromUri("/models"),
      ]);
      return faceapi;
    })();
  }
  return apiPromise;
}

type Pt = { x: number; y: number };
const centroid = (pts: Pt[]): Pt => ({
  x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
  y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
});

// Piksel yang plausibel kulit (buang rambut/hijab/background yang keliru ter-sample).
// Strict lebih selektif (kurangi kontaminasi); loose sebagai fallback kalau piksel kurang.
function isSkinStrict([r, g, b]: RGB): boolean {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  return r > 80 && r > g && g > b && r - b > 15 && mx - mn > 15 && r < 245;
}
function isSkin([r, g, b]: RGB): boolean {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  return r > 60 && g > 30 && b > 15 && r >= g && g >= b && r - b > 8 && mx - mn > 8 && r < 250;
}
// Last-resort untuk kulit sangat gelap (deep skin) — floor terang rendah supaya
// tidak keliru mengecualikannya (bias face-detector/threshold pada kulit gelap).
function isSkinDark([r, g, b]: RGB): boolean {
  return r > 22 && r >= g && g >= b && r - b >= 2 && r < 250;
}

const median = (xs: number[]): number => xs.slice().sort((a, b) => a - b)[xs.length >> 1];
function medianRGB(px: RGB[]): RGB {
  return [median(px.map((p) => p[0])), median(px.map((p) => p[1])), median(px.map((p) => p[2]))];
}

// Kumpulkan piksel dalam kotak radius r di sekitar (cx,cy), opsional difilter.
function collect(
  data: Uint8ClampedArray, w: number, h: number,
  cx: number, cy: number, r: number, keep?: (p: RGB) => boolean,
): RGB[] {
  const out: RGB[] = [];
  const x0 = Math.max(0, Math.round(cx - r)), x1 = Math.min(w - 1, Math.round(cx + r));
  const y0 = Math.max(0, Math.round(cy - r)), y1 = Math.min(h - 1, Math.round(cy + r));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = (y * w + x) * 4;
      const p: RGB = [data[i], data[i + 1], data[i + 2]];
      if (!keep || keep(p)) out.push(p);
    }
  }
  return out;
}

const luma = ([r, g, b]: RGB) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

// Kumpulkan piksel dalam bounding-box beberapa landmark (dgn padding).
// Untuk mata: bbox 6 titik mencakup sklera di sisi iris — radius pusat meleset.
function collectBBox(
  data: Uint8ClampedArray, w: number, h: number, pts: Pt[], pad: number,
): RGB[] {
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const x0 = Math.max(0, Math.round(Math.min(...xs) - pad));
  const x1 = Math.min(w - 1, Math.round(Math.max(...xs) + pad));
  const y0 = Math.max(0, Math.round(Math.min(...ys) - pad * 1.5));
  const y1 = Math.min(h - 1, Math.round(Math.max(...ys) + pad * 1.5));
  const out: RGB[] = [];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = (y * w + x) * 4;
      out.push([data[i], data[i + 1], data[i + 2]]);
    }
  }
  return out;
}

export async function computeAnchors(img: HTMLImageElement): Promise<FaceAnchors | null> {
  try {
    const faceapi = await loadApi();
    // Gambar ke canvas (cap 640px) — landmark & sampling di ruang piksel yang sama.
    const scale = Math.min(1, 640 / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * scale), h = Math.round(img.naturalHeight * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, w, h);

    // Tiny detector sensitif ke inputSize (416 kadang miss wajah yang jelas) —
    // coba beberapa ukuran sampai ketemu. Murah (~150ms), biasanya hit pertama.
    let det = null;
    for (const inputSize of [320, 224, 512, 416]) {
      det = await faceapi
        .detectSingleFace(canvas, new faceapi.TinyFaceDetectorOptions({ inputSize, scoreThreshold: 0.4 }))
        .withFaceLandmarks();
      if (det) break;
    }
    if (!det) return null;

    const p = det.landmarks.positions as Pt[];
    const data = ctx.getImageData(0, 0, w, h).data;
    const faceW = det.detection.box.width;
    const rSkin = Math.max(3, faceW * 0.05);
    const eyePad = Math.max(1, faceW * 0.012);

    // Pipi kiri/kanan + dahi → piksel kulit
    const lCheek = centroid([p[36], p[48], p[31]]);
    const rCheek = centroid([p[45], p[54], p[35]]);
    const midBrow = centroid([p[19], p[24]]);
    const eyeMid = centroid([p[37], p[44]]);
    const forehead = { x: midBrow.x + (midBrow.x - eyeMid.x) * 1.2, y: midBrow.y + (midBrow.y - eyeMid.y) * 1.4 };
    // Tiered: filter ketat dulu (kurang kontaminasi rambut/hijab); longgarkan
    // hanya kalau piksel kurang.
    const gatherSkin = (keep: (p: RGB) => boolean) => [
      ...collect(data, w, h, lCheek.x, lCheek.y, rSkin, keep),
      ...collect(data, w, h, rCheek.x, rCheek.y, rSkin, keep),
      ...collect(data, w, h, forehead.x, forehead.y, rSkin, keep),
    ];
    let skinPx = gatherSkin(isSkinStrict);
    if (skinPx.length < 60) skinPx = gatherSkin(isSkin);
    if (skinPx.length < 40) skinPx = gatherSkin(isSkinDark); // kulit sangat gelap
    if (skinPx.length < 30) return null; // sampling tak meyakinkan → fallback
    const skinRGB = medianRGB(skinPx);

    // Kotak mata dari bounding-box 6 landmark (mencakup sklera di sisi iris).
    const eyeBox = [
      ...collectBBox(data, w, h, p.slice(36, 42), eyePad),
      ...collectBBox(data, w, h, p.slice(42, 48), eyePad),
    ];
    // White-balance dari sklera DICOBA & DITOLAK: model 68-landmark tak memisahkan
    // sklera dari kelopak/kulit pucat, jadi "sklera" ikut mengambil kulit dan
    // koreksi meng-overcorrect (kulit pucat → abu, hue rusak). Tanpa segmentasi
    // mata sungguhan ini lebih berbahaya daripada tak dikoreksi — auto-WB HP pada
    // foto cahaya wajar sudah cukup dekat. Biarkan identitas. (Lihat whiteBalanceGains.)
    const whiteBalanced = false;
    const gains: RGB = [1, 1, 1];

    // Iris: piksel gelap-menengah di pusat mata (buang pupil hitam & pantulan terang).
    const irisPx = eyeBox.filter((px) => {
      const l = luma(px);
      return l > 25 && l < luma(skinRGB) * 0.8;
    });
    const eyeHex = toHex(applyGains(irisPx.length >= 6 ? medianRGB(irisPx) : skinRGB, gains));

    // Alis/rambut: piksel tergelap di area alis → L* untuk kontras.
    const browPx = collect(data, w, h, midBrow.x, midBrow.y, rSkin).sort((a, b) => luma(a) - luma(b));
    const browRGB = browPx.length ? medianRGB(browPx.slice(0, Math.max(1, browPx.length >> 2))) : skinRGB;

    const skinLab = rgbToLab(applyGains(skinRGB, gains));
    const itaVal = ita(skinLab.L, skinLab.b);
    const { undertone, hue } = undertoneFromLab(skinLab.a, skinLab.b, itaVal);

    return {
      skin: { hex: toHex(applyGains(skinRGB, gains)), L: +skinLab.L.toFixed(1), a: +skinLab.a.toFixed(1), b: +skinLab.b.toFixed(1) },
      ita: +itaVal.toFixed(1),
      depth: depthFromIta(itaVal),
      undertone,
      undertoneHue: +hue.toFixed(1),
      eyeHex,
      contrast: contrastLevel(skinLab.L, rgbToLab(browRGB).L),
      whiteBalanced,
      detectionScore: +det.detection.score.toFixed(2),
    };
  } catch {
    return null; // apa pun yang gagal → fallback pure-LLM
  }
}
