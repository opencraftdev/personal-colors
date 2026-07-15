import { readFileSync } from "fs";
import path from "path";
import { NextResponse } from "next/server";
import type { FaceAnchors } from "@/lib/analysis";

// Analisis personal color via OmniRoute (OpenAI-compatible, model codex vision).
// Harness prompt-nya di lib/analyst.md.

export const maxDuration = 300;

const SYSTEM_PROMPT = readFileSync(path.join(process.cwd(), "lib/analyst.md"), "utf8");

// Anchor terukur dari piksel wajah → blok "ground truth" untuk LLM (Opsi B).
function anchorBlock(a: FaceAnchors): string {
  return [
    "HASIL PENGUKURAN PIKSEL WAJAH (ground truth — prioritaskan di atas penilaian visual mentah",
    "untuk undertone, depth, kontras, skin hex, dan eye hex; foto tetap dipakai untuk chroma & season):",
    `- Skin CIELAB: L*=${a.skin.L} a*=${a.skin.a} b*=${a.skin.b} (hex ${a.skin.hex})`,
    `- ITA°=${a.ita} → depth kulit: ${a.depth}`,
    `- Undertone terukur: ${a.undertone} (hue a*b* = ${a.undertoneHue}°)`,
    `- Kontras kulit↔rambut/alis: ${a.contrast}`,
    `- Warna mata (iris) terukur: ${a.eyeHex}`,
    `- White-balance dikoreksi via sklera: ${a.whiteBalanced ? "ya" : "tidak"}; skor deteksi ${a.detectionScore}`,
    "Gunakan angka ini sebagai kebenaran; buat season & seluruh palet konsisten dengannya.",
  ].join("\n");
}

export async function POST(req: Request) {
  const { image, anchors } = (await req.json()) as { image?: string; anchors?: FaceAnchors | null };
  if (!image?.startsWith("data:image/")) {
    return NextResponse.json({ error: "bad-request", message: "Foto tidak terbaca." }, { status: 400 });
  }

  const base = process.env.OMNIROUTE_BASE_URL;
  const key = process.env.OMNIROUTE_API_KEY;
  if (!base || !key) {
    return NextResponse.json(
      { error: "config", message: "Backend analisis belum dikonfigurasi." },
      { status: 500 }
    );
  }

  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(280_000),
      body: JSON.stringify({
        // ponytail: tanpa ini OmniRoute default streaming SSE dan res.json() gagal
        stream: false,
        model: process.env.OMNIROUTE_MODEL ?? "codex/gpt-5.5-medium",
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "user",
            content: [
              {
                type: "text",
                text:
                  "Analisis personal color dari foto ini. Balas hanya dengan JSON sesuai skema." +
                  (anchors ? "\n\n" + anchorBlock(anchors) : ""),
              },
              { type: "image_url", image_url: { url: image } },
            ],
          },
        ],
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      console.error("omniroute error", res.status, body.slice(0, 500));
      return NextResponse.json(
        { error: "upstream", message: "Analis sedang sibuk — coba lagi sebentar lagi." },
        { status: 502 }
      );
    }

    const json = (await res.json()) as { choices: { message: { content: string } }[] };
    const raw = json.choices?.[0]?.message?.content ?? "";
    // model kadang membungkus dengan ```json fence walau dilarang — kupas dulu
    const cleaned = raw.replace(/^[\s\S]*?```(?:json)?\s*/, (m) => (raw.includes("```") ? "" : m))
      .replace(/```[\s\S]*$/, "")
      .trim();
    const parsed = JSON.parse(cleaned.startsWith("{") ? cleaned : raw.trim());

    if (parsed.error) {
      return NextResponse.json(parsed, { status: 422 });
    }
    // Model murah sesekali menjatuhkan field → Report crash (undefined.map).
    // Tolak respons tak lengkap di sini supaya user dapat "coba lagi", bukan layar putih.
    const p = parsed;
    const objsOk = [
      p.characteristics, p.analysis, p.analysis?.skinTone, p.analysis?.eyeColor,
      p.makeup, p.metals, p.accessories, p.glasses, p.hijab, p.jewelry, p.style,
    ].every((o) => o && typeof o === "object");
    const arrsOk = [
      p.bestColors, p.avoidColors, p.neutrals, p.outfits,
      p.makeup?.foundation, p.makeup?.blush, p.makeup?.contour, p.makeup?.highlighter,
      p.makeup?.lip, p.makeup?.eyeshadow, p.makeup?.eyeliner, p.makeup?.mascara, p.makeup?.bestTone,
      p.accessories?.accentColors, p.accessories?.bestItems,
      p.glasses?.frameColors, p.glasses?.frameShapes, p.glasses?.tips,
      p.hijab?.bestColors, p.hijab?.avoid, p.hijab?.tips,
      p.jewelry?.styles, p.jewelry?.avoid, p.style?.fits, p.style?.patterns,
    ].every((a) => Array.isArray(a) && a.length > 0);
    const outfitsOk =
      Array.isArray(p.outfits) &&
      p.outfits.every((o: { colors?: unknown[] }) => Array.isArray(o?.colors) && o.colors.length > 0);
    if (!p.season || typeof p.confidence !== "number" || !objsOk || !arrsOk || !outfitsOk) {
      throw new Error("schema mismatch");
    }
    return NextResponse.json(parsed);
  } catch (e) {
    console.error("analyze failed", e);
    return NextResponse.json(
      { error: "analyze-failed", message: "Analisis gagal diproses — coba upload ulang fotomu." },
      { status: 500 }
    );
  }
}
