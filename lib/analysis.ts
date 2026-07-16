export type Swatch = { name: string; hex: string; tag?: "day" | "night" };
export type AvoidSwatch = Swatch & { reason: string };

// Hasil pengukuran warna dari piksel wajah (Opsi B). Dikirim ke /api/analyze
// sebagai ground truth. null kalau wajah tak terdeteksi → fallback pure-LLM.
export type FaceAnchors = {
  skin: { hex: string; L: number; a: number; b: number };
  ita: number;
  depth: string; // very light | light | intermediate | tan | brown | dark
  undertone: "warm" | "neutral" | "cool";
  undertoneHue: number;
  eyeHex: string;
  contrast: "low" | "medium" | "high";
  whiteBalanced: boolean; // apakah koreksi WB via sklera diterapkan
  detectionScore: number;
};

export type Analysis = {
  season: string;
  seasonLabel: string;
  subtype: string;
  confidence: number;
  // posisi 0..1 di tiga sumbu karakteristik warna
  characteristics: { warmth: number; contrast: number; chroma: number };
  analysis: {
    skinTone: Swatch;
    undertone: "warm" | "cool" | "neutral";
    contrast: "low" | "medium" | "high";
    eyeColor: Swatch;
  };
  bestColors: Swatch[];
  avoidColors: AvoidSwatch[];
  makeup: {
    bestTone: string[];
    foundation: Swatch[];
    blush: Swatch[];
    contour: Swatch[];
    highlighter: Swatch[];
    lip: Swatch[];
    eyeshadow: Swatch[];
    eyeliner: Swatch[];
    mascara: Swatch[];
  };
  metals: { best: "gold" | "silver" | "rose gold"; notes: string };
  accessories: {
    accentColors: Swatch[];
    bestItems: string[];
  };
  glasses: { frameColors: Swatch[]; frameShapes: string[]; tips: string[] };
  hijab: { bestColors: Swatch[]; avoid: Swatch[]; tips: string[] };
  jewelry: { styles: string[]; size: string; avoid: string[] };
  outfits: { title: string; colors: Swatch[] }[];
  neutrals: Swatch[];
  style: { fits: string[]; patterns: string[] };
  summary: string;
};

// ponytail: mock result untuk develop UI — diganti respons POST /api/analyze di langkah backend
export const MOCK: Analysis = {
  season: "warm-autumn",
  seasonLabel: "Warm Autumn",
  subtype: "Light to Medium",
  confidence: 0.86,
  characteristics: { warmth: 0.78, contrast: 0.45, chroma: 0.38 },
  analysis: {
    skinTone: { name: "Warm beige", hex: "#c89f82" },
    undertone: "warm",
    contrast: "medium",
    eyeColor: { name: "Dark brown", hex: "#3b2a20" },
  },
  bestColors: [
    { name: "Terracotta", hex: "#c96f4a" },
    { name: "Burnt sienna", hex: "#a8552f" },
    { name: "Camel", hex: "#c19a6b" },
    { name: "Olive", hex: "#7a7a45" },
    { name: "Mustard", hex: "#d4a437" },
    { name: "Rust", hex: "#b3502a" },
    { name: "Warm teal", hex: "#317873" },
    { name: "Salmon", hex: "#e8967a" },
    { name: "Moss green", hex: "#8a9a5b" },
    { name: "Pumpkin", hex: "#d9772f" },
    { name: "Warm coral", hex: "#e07a5f" },
    { name: "Deep gold", hex: "#b8860b" },
  ],
  avoidColors: [
    { name: "Icy blue", hex: "#bfe0f0", reason: "Nada dingin membuat kulit terlihat kusam." },
    { name: "Fuchsia", hex: "#d5218f", reason: "Terlalu tajam untuk kontras medium-mu." },
    { name: "Pure white", hex: "#ffffff", reason: "Terlalu keras — pilih ivory atau cream." },
    { name: "Charcoal black", hex: "#2b2b2b", reason: "Menyerap kehangatan wajahmu — pilih dark brown." },
    { name: "Lavender", hex: "#c3b1e1", reason: "Undertone ungu-dingin bertabrakan dengan kulit warm." },
  ],
  makeup: {
    bestTone: ["Warm & natural", "Soft & glossy", "Fresh & healthy look", "Medium coverage"],
    foundation: [
      { name: "Warm ivory", hex: "#e8c9a8" },
      { name: "Warm beige", hex: "#d9b48f" },
      { name: "Golden sand", hex: "#c9a077" },
    ],
    blush: [
      { name: "Peach", hex: "#efad8b", tag: "day" },
      { name: "Warm apricot", hex: "#e6935c", tag: "day" },
      { name: "Terracotta blush", hex: "#c67b5c", tag: "night" },
    ],
    contour: [
      { name: "Soft caramel", hex: "#b98a63" },
      { name: "Warm taupe", hex: "#a5825f" },
    ],
    highlighter: [
      { name: "Champagne", hex: "#f2ddb8" },
      { name: "Gold pearl", hex: "#ecd39a" },
    ],
    lip: [
      { name: "Warm nude", hex: "#b57b5f", tag: "day" },
      { name: "Peachy coral", hex: "#d98868", tag: "day" },
      { name: "Brick red", hex: "#9e3b2b", tag: "night" },
      { name: "Spiced cinnamon", hex: "#a44a2a", tag: "night" },
    ],
    eyeshadow: [
      { name: "Champagne", hex: "#e8d3b0", tag: "day" },
      { name: "Warm taupe", hex: "#b09680", tag: "day" },
      { name: "Copper", hex: "#b87333", tag: "night" },
      { name: "Bronze", hex: "#8c5a2b", tag: "night" },
      { name: "Golden olive", hex: "#9a8a4f", tag: "night" },
    ],
    eyeliner: [
      { name: "Warm brown", hex: "#5b3a29" },
      { name: "Espresso", hex: "#3e2a1e" },
    ],
    mascara: [{ name: "Brown black", hex: "#2f2118" }],
  },
  metals: {
    best: "gold",
    notes:
      "Gold dan brushed gold paling menyatu dengan undertone warm-mu. Rose gold masih aman; hindari silver terang di dekat wajah.",
  },
  accessories: {
    accentColors: [
      { name: "Cream", hex: "#f3e9d8" },
      { name: "Camel", hex: "#c19a6b" },
      { name: "Terracotta", hex: "#c96f4a" },
      { name: "Olive", hex: "#7a7a45" },
      { name: "Warm brown", hex: "#5b3a29" },
    ],
    bestItems: [
      "Jam tangan gold, strap kulit tan",
      "Anting hoop gold kecil",
      "Kalung rantai gold tipis",
      "Tas kulit cream / tan",
      "Scarf motif earthy",
    ],
  },
  glasses: {
    frameColors: [
      { name: "Brown", hex: "#5b3a29" },
      { name: "Tortoise", hex: "#8a5a2b" },
      { name: "Gold", hex: "#d4af37" },
      { name: "Rose gold", hex: "#b76e79" },
      { name: "Transparent warm", hex: "#e8d3b8" },
    ],
    frameShapes: ["Round", "Soft square", "Cat eye", "Rectangle gold-rim"],
    tips: [
      "Pilih frame bernuansa warm — coklat, tortoise, atau gold",
      "Frame transparan warm cocok untuk daily look",
      "Hindari frame hitam pekat dan silver terang",
    ],
  },
  hijab: {
    bestColors: [
      { name: "Cream", hex: "#f3e9d8" },
      { name: "Beige", hex: "#d9c5a5" },
      { name: "Latte", hex: "#b89b7a" },
      { name: "Caramel", hex: "#a9744f" },
      { name: "Olive", hex: "#7a7a45" },
      { name: "Terracotta", hex: "#c96f4a" },
      { name: "Mocha", hex: "#8b6a52" },
      { name: "Warm dusty rose", hex: "#c99286" },
    ],
    avoid: [
      { name: "Pure white", hex: "#ffffff" },
      { name: "Jet black", hex: "#1a1a1a" },
      { name: "Fuchsia", hex: "#d5218f" },
      { name: "Cool grey", hex: "#9aa5ad" },
    ],
    tips: [
      "Pilih bahan matte, bukan glossy — lebih menyatu dengan undertone warm",
      "Nuansa earthy di dekat wajah bikin kulit terlihat lebih cerah",
      "Kalau mau warna terang, pilih yang hangat (coral, mustard) bukan icy",
    ],
  },
  jewelry: {
    styles: ["Stud earrings", "Small hoops", "Dainty necklace", "Bentuk organik / petals"],
    size: "Kecil sampai medium — proporsional dengan kontras wajahmu yang medium.",
    avoid: ["Silver terang di dekat wajah", "Statement oversized", "Akrilik warna neon"],
  },
  outfits: [
    {
      title: "Everyday warm",
      colors: [
        { name: "Camel", hex: "#c19a6b" },
        { name: "Cream", hex: "#f3e9d8" },
        { name: "Rust", hex: "#b3502a" },
      ],
    },
    {
      title: "Earthy statement",
      colors: [
        { name: "Olive", hex: "#7a7a45" },
        { name: "Mustard", hex: "#d4a437" },
        { name: "Chocolate", hex: "#5b3a29" },
      ],
    },
    {
      title: "Soft evening",
      colors: [
        { name: "Warm teal", hex: "#317873" },
        { name: "Ivory", hex: "#f6f1e4" },
        { name: "Deep gold", hex: "#b8860b" },
      ],
    },
    {
      title: "Monokrom hangat",
      colors: [
        { name: "Latte", hex: "#b89b7a" },
        { name: "Mocha", hex: "#8b6a52" },
        { name: "Espresso", hex: "#3e2a1e" },
      ],
    },
  ],
  neutrals: [
    { name: "Cream", hex: "#f3e9d8" },
    { name: "Ivory", hex: "#f6f1e4" },
    { name: "Warm taupe", hex: "#b09680" },
    { name: "Chocolate", hex: "#5b3a29" },
    { name: "Dark olive", hex: "#55583c" },
  ],
  style: {
    fits: ["Relaxed fit", "Soft structure", "Flowy", "Natural fabric — linen & katun"],
    patterns: ["Floral kecil", "Stripe earthy", "Checks halus", "Polos bertekstur"],
  },
  summary:
    "Kamu bersinar di warna-warna hangat dan membumi — bayangkan daun musim gugur, rempah, dan cahaya sore. Semakin dekat warna ke terracotta dan camel, semakin hidup wajahmu terlihat.",
};
