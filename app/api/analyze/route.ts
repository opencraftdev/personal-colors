import { readFileSync } from "fs";
import path from "path";
import { NextResponse } from "next/server";

// Analisis personal color via OmniRoute (OpenAI-compatible, model codex vision).
// Harness prompt-nya di lib/analyst.md.

export const maxDuration = 300;

const SYSTEM_PROMPT = readFileSync(path.join(process.cwd(), "lib/analyst.md"), "utf8");

export async function POST(req: Request) {
  const { image } = (await req.json()) as { image?: string };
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
        model: process.env.OMNIROUTE_MODEL ?? "codex/gpt-5.5-high",
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: "Analisis personal color dari foto ini. Balas hanya dengan JSON sesuai skema.",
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
    if (!parsed.season || !Array.isArray(parsed.bestColors)) {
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
