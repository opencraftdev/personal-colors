import { NextResponse } from "next/server";
import type { Analysis, Swatch } from "@/lib/analysis";
import { rgb, hueWord, photoColorScore } from "@/lib/color";

// Produk makeup real (Makeup API, gratis tanpa key) + foto stock real (Pexels).
// Semua di-cache in-memory: data makeup statis, foto di-cache 1 jam per query.

export type Product = {
  brand: string;
  name: string;
  image: string;
  link: string;
  shade: { name: string; hex: string };
};

export type Photo = {
  id: number;
  src: string;
  alt: string;
  link: string;
  photographer: string;
  source: "Pexels" | "Unsplash" | "Pixabay";
};

type MakeupApiProduct = {
  brand: string | null;
  name: string;
  image_link: string | null;
  product_link: string | null;
  product_colors: { hex_value: string; colour_name: string | null }[];
};

const makeupCache = new Map<string, MakeupApiProduct[]>();

async function makeupProducts(type: string): Promise<MakeupApiProduct[]> {
  const cached = makeupCache.get(type);
  if (cached) return cached;
  try {
    const res = await fetch(
      `https://makeup-api.herokuapp.com/api/v1/products.json?product_type=${type}`,
      { signal: AbortSignal.timeout(15000) }
    );
    if (!res.ok) return [];
    const all = (await res.json()) as MakeupApiProduct[];
    const usable = all.filter((p) => p.image_link && p.brand && p.product_colors?.length);
    makeupCache.set(type, usable);
    return usable;
  } catch {
    return [];
  }
}

function dist(a: string, b: string) {
  const ra = rgb(a);
  const rb = rgb(b);
  if (!ra || !rb) return Infinity;
  return (ra[0] - rb[0]) ** 2 + (ra[1] - rb[1]) ** 2 + (ra[2] - rb[2]) ** 2;
}

// Brand mainstream diprioritaskan biar hasilnya dikenali user.
const KNOWN_BRANDS = new Set([
  "maybelline", "nyx", "l'oreal", "revlon", "covergirl", "milani", "wet n wild",
  "e.l.f.", "almay", "physicians formula", "rimmel london", "smashbox", "clinique", "dior",
]);

// Banyak image link di dataset sudah mati — cek dulu sebelum dikirim ke client.
const aliveCache = new Map<string, boolean>();
async function imageAlive(url: string): Promise<boolean> {
  const cached = aliveCache.get(url);
  if (cached !== undefined) return cached;
  let ok = false;
  try {
    const res = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(5000) });
    ok = res.ok && (res.headers.get("content-type") ?? "").startsWith("image/");
  } catch {
    ok = false;
  }
  aliveCache.set(url, ok);
  return ok;
}

// Ambil n produk (gambar hidup, brand bervariasi) dengan shade terdekat ke swatch target.
async function pickProducts(
  products: MakeupApiProduct[],
  targets: Swatch[],
  n = 3
): Promise<Product[]> {
  const scored = products
    .map((p) => {
      let best = { d: Infinity, hex: "", name: "" };
      for (const c of p.product_colors) {
        for (const t of targets) {
          const d = dist(c.hex_value, t.hex);
          if (d < best.d) best = { d, hex: c.hex_value, name: c.colour_name ?? t.name };
        }
      }
      const known = KNOWN_BRANDS.has(p.brand!.toLowerCase().trim());
      return { p, best, known };
    })
    .filter((s) => s.best.d < Infinity)
    .sort((a, b) => Number(b.known) - Number(a.known) || a.best.d - b.best.d);

  // Dataset makeup-api ~85-95% gambar mati → cek aliveness BERURUTAN dulu bikin
  // endpoint lambat & strip sering kosong. Cek pool teratas SEKALIGUS (paralel),
  // baru ambil n pertama yang hidup dengan brand bervariasi.
  const pool = scored.slice(0, 40).map((s) => ({ ...s, image: s.p.image_link!.replace(/^http:/, "https:") }));
  const alive = await Promise.all(pool.map((s) => imageAlive(s.image)));

  const out: Product[] = [];
  const seenBrand = new Set<string>();
  for (let i = 0; i < pool.length && out.length < n; i++) {
    if (!alive[i]) continue;
    const { p, best, image } = pool[i];
    if (seenBrand.has(p.brand!)) continue; // variasi brand biar nggak 3 produk merek sama
    seenBrand.add(p.brand!);
    out.push({
      brand: p.brand!,
      name: p.name.trim(),
      image,
      link: (p.product_link ?? "").replace(/^http:/, "https:"),
      shade: { name: best.name, hex: best.hex },
    });
  }
  return out;
}

// --- Foto stock: Pexels + Pixabay + Unsplash, digabung lalu di-rank warna ---

type RawPhoto = Photo & { avg?: string };

const photoCache = new Map<string, { t: number; data: RawPhoto[] }>();
const PHOTO_TTL = 60 * 60 * 1000;

async function cachedFetch(key: string, fn: () => Promise<RawPhoto[]>): Promise<RawPhoto[]> {
  const hit = photoCache.get(key);
  if (hit && Date.now() - hit.t < PHOTO_TTL) return hit.data;
  try {
    const data = await fn();
    photoCache.set(key, { t: Date.now(), data });
    return data;
  } catch {
    return [];
  }
}

// Pixabay & Unsplash cuma terima nama warna, bukan hex — petakan via HSL.
function colorName(hex: string, vendor: "pixabay" | "unsplash"): string | undefined {
  const c = rgb(hex);
  if (!c) return undefined;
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
  if (s < 0.15) return l > 0.85 ? "white" : l < 0.2 ? "black" : vendor === "pixabay" ? "gray" : "black_and_white";
  if (vendor === "pixabay" && h >= 15 && h < 50 && l < 0.45) return "brown";
  if (h < 15 || h >= 345) return "red";
  if (h < 45) return "orange";
  if (h < 70) return "yellow";
  if (h < 160) return "green";
  if (h < 200) return vendor === "pixabay" ? "turquoise" : "teal";
  if (h < 260) return "blue";
  if (h < 290) return vendor === "pixabay" ? "lilac" : "purple";
  return vendor === "pixabay" ? "pink" : "magenta";
}

async function pexelsRaw(query: string, color?: string): Promise<RawPhoto[]> {
  const key = process.env.PEXELS_API_KEY;
  if (!key) return [];
  return cachedFetch(`pexels|${query}|${color ?? ""}`, async () => {
    const params = new URLSearchParams({ query, per_page: "15", orientation: "portrait" });
    if (color) params.set("color", color);
    const res = await fetch(`https://api.pexels.com/v1/search?${params}`, {
      headers: { Authorization: key },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      photos: {
        id: number;
        url: string;
        alt: string | null;
        photographer: string;
        avg_color: string | null;
        src: { medium: string };
      }[];
    };
    return json.photos.map((p) => ({
      id: p.id,
      src: p.src.medium,
      alt: p.alt ?? query,
      link: p.url,
      photographer: p.photographer,
      source: "Pexels" as const,
      avg: p.avg_color ?? undefined,
    }));
  });
}

async function unsplashRaw(query: string, color?: string): Promise<RawPhoto[]> {
  const key = process.env.UNSPLASH_ACCESS_KEY;
  if (!key) return [];
  return cachedFetch(`unsplash|${query}|${color ?? ""}`, async () => {
    const params = new URLSearchParams({ query, per_page: "10", orientation: "portrait" });
    const named = color && colorName(color, "unsplash");
    if (named) params.set("color", named);
    const res = await fetch(`https://api.unsplash.com/search/photos?${params}`, {
      headers: { Authorization: `Client-ID ${key}` },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      results: {
        id: string;
        alt_description: string | null;
        color: string | null;
        urls: { small: string };
        links: { html: string };
        user: { name: string };
      }[];
    };
    return json.results.map((p, i) => ({
      id: i,
      src: p.urls.small,
      alt: p.alt_description ?? query,
      // utm wajib sesuai guideline Unsplash
      link: `${p.links.html}?utm_source=colorimaji&utm_medium=referral`,
      photographer: p.user.name,
      source: "Unsplash" as const,
      avg: p.color ?? undefined,
    }));
  });
}

// Pencarian Pixabay literal berbasis tag: butuh query sederhana,
// dan filter warnanya bikin hasil kelaparan — jadi tanpa colors param.
async function pixabayRaw(query: string): Promise<RawPhoto[]> {
  const key = process.env.PIXABAY_API_KEY;
  if (!key) return [];
  return cachedFetch(`pixabay|${query}`, async () => {
    const params = new URLSearchParams({
      key,
      q: query,
      image_type: "photo",
      orientation: "vertical",
      per_page: "10",
      safesearch: "true",
    });
    const res = await fetch(`https://pixabay.com/api/?${params}`, {
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      hits: { id: number; pageURL: string; tags: string; user: string; webformatURL: string }[];
    };
    // Pixabay tidak kasih avg color → ikut pool tanpa avg (jadi fallback saat ranking warna)
    return json.hits.map((p) => ({
      id: p.id,
      src: p.webformatURL,
      alt: p.tags,
      link: p.pageURL,
      photographer: p.user,
      source: "Pixabay" as const,
    }));
  });
}

// Gabung semua sumber: rank per sumber pakai avg color (kalau ada),
// lalu selang-seling antar sumber biar semuanya kebagian tampil.
async function searchPhotos(
  query: string,
  color?: string,
  pixabayQuery?: string,
  n = 4
): Promise<Photo[]> {
  // Suntikkan nama warna ke query supaya SUBJEK foto benar-benar sewarna
  // rekomendasi (mis. "pink hijab"), bukan sekadar rata-rata piksel yang mirip.
  const word = color ? hueWord(color) : undefined;
  const withColor = (q: string) => (word ? `${word} ${q}` : q);
  // Pexels hanya memfilter lewat NAMA warna (hex diabaikan diam-diam); samakan kosakata.
  const PEXELS_ALIAS: Record<string, string> = { teal: "turquoise", purple: "violet" };
  const pexelsColor = word ? PEXELS_ALIAS[word] ?? word : undefined;
  const results = await Promise.all([
    pexelsRaw(withColor(query), pexelsColor),
    unsplashRaw(withColor(query), color),
    pixabayRaw(withColor(pixabayQuery ?? query)),
  ]);
  const lists = results
    .map((list) =>
      color
        ? [...list].sort((a, b) => photoColorScore(a.avg, color) - photoColorScore(b.avg, color))
        : list
    )
    .filter((list) => list.length);
  const out: RawPhoto[] = [];
  for (let i = 0; out.length < n && lists.some((l) => i < l.length); i++) {
    for (const list of lists) {
      if (out.length >= n) break;
      if (list[i]) out.push(list[i]);
    }
  }
  return out.map(({ avg: _avg, ...photo }) => photo);
}

export async function POST(req: Request) {
  const a = (await req.json()) as Analysis;

  const [lipstick, blush, eyeshadow, foundation, hijab, outfit, jewelry, glasses] =
    await Promise.all([
      makeupProducts("lipstick"),
      makeupProducts("blush"),
      makeupProducts("eyeshadow"),
      makeupProducts("foundation"),
      // query menyebut "indonesia" supaya subjek fotonya orang Indonesia
      searchPhotos("ootd hijab indonesia", a.hijab.bestColors[0]?.hex, "hijab indonesia"),
      searchPhotos("ootd modest fashion indonesia", a.bestColors[0]?.hex, "muslim fashion indonesia"),
      searchPhotos(`${a.metals.best} jewelry woman elegant`, undefined, `${a.metals.best} jewelry woman`),
      searchPhotos("eyeglasses frame", a.glasses.frameColors[0]?.hex, "eyeglasses"),
    ]);

  const [lip, blushP, eyeshadowP, foundationP] = await Promise.all([
    pickProducts(lipstick, a.makeup.lip),
    pickProducts(blush, a.makeup.blush),
    pickProducts(eyeshadow, a.makeup.eyeshadow),
    pickProducts(foundation, a.makeup.foundation),
  ]);

  return NextResponse.json({
    products: { lip, blush: blushP, eyeshadow: eyeshadowP, foundation: foundationP },
    photos: { hijab, outfit, jewelry, glasses },
  });
}
