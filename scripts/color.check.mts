// Runnable check untuk lib/color.ts — jalankan:
//   node --experimental-strip-types scripts/color.check.mts
import {
  hueWord, photoColorScore, rgbToLab, ita, depthFromIta, undertoneFromLab,
  whiteBalanceGains, applyGains, contrastLevel, toHex,
} from "../lib/color.ts";

let fail = 0;
const eq = (got: unknown, want: unknown, msg: string) => {
  if (got !== want) { console.error(`FAIL ${msg}: got ${got}, want ${want}`); fail++; }
};
const ok = (cond: boolean, msg: string) => {
  if (!cond) { console.error(`FAIL ${msg}`); fail++; }
};

// hueWord memetakan hex ke kata pencarian yang benar
eq(hueWord("#ff5fa2"), "pink", "pink");
eq(hueWord("#c96f4a"), "brown", "terracotta→brown"); // gelap+oranye = coklat
eq(hueWord("#e8967a"), "orange", "salmon→orange");
eq(hueWord("#317873"), "teal", "warm teal");
eq(hueWord("#2b4c9b"), "blue", "royal blue");
eq(hueWord("#7a7a45"), "green", "olive→green");
eq(hueWord("#ffffff"), "white", "white");
eq(hueWord("#1a1a1a"), "black", "black");
eq(hueWord("bad"), undefined, "invalid hex");

// photoColorScore: foto sewarna target menang atas foto beda warna / abu-abu
const target = "#ff5fa2"; // pink
ok(photoColorScore("#f7a8c8", target) < photoColorScore("#4a86c9", target), "pink foto < biru foto");
ok(photoColorScore("#f7a8c8", target) < photoColorScore("#9a9a9a", target), "pink foto < abu-abu");
ok(photoColorScore(undefined, target) === 1e9, "avg kosong = skor maksimum");
// target netral (beige): dicocokkan lewat kecerahan, bukan hue
const beige = "#d9c5a5";
ok(photoColorScore("#dccbb0", beige) < photoColorScore("#3a2f22", beige), "beige terang < coklat gelap");

const near = (got: number, want: number, tol: number, msg: string) => {
  if (Math.abs(got - want) > tol) { console.error(`FAIL ${msg}: got ${got.toFixed(2)}, want ~${want}`); fail++; }
};

// rgbToLab vs nilai referensi sRGB→CIELAB (D65) yang diketahui
const white = rgbToLab([255, 255, 255]);
near(white.L, 100, 0.5, "lab white L"); near(white.a, 0, 0.5, "lab white a"); near(white.b, 0, 0.5, "lab white b");
const red = rgbToLab([255, 0, 0]);
near(red.L, 53.24, 1, "lab red L"); near(red.a, 80.09, 1.5, "lab red a"); near(red.b, 67.2, 1.5, "lab red b");
near(rgbToLab([128, 128, 128]).L, 53.6, 1, "lab gray L");
near(toHex([255, 0, 0]) === "#ff0000" ? 1 : 0, 1, 0, "toHex red");

// ITA° + depth: kulit terang → ITA tinggi (light), kulit gelap → ITA negatif (dark)
near(ita(66.3, 25), 33.1, 0.5, "ita light-intermediate"); // dari prototipe (east_8789224)
eq(depthFromIta(ita(66.3, 25)), "intermediate", "depth intermediate");
eq(depthFromIta(51.2), "light", "depth light");
eq(depthFromIta(-38.1), "dark", "depth dark"); // kulit gelap dari prototipe
ok(ita(70, 15) > ita(40, 12), "kulit terang ITA > kulit gelap");

// undertone: kulit golden (b tinggi) = warm, kulit pinkish (a>b) = cool
eq(undertoneFromLab(12.6, 25.0, 33).undertone, "warm", "golden→warm");   // east_8789224
eq(undertoneFromLab(15.3, 13.5, 51).undertone, "cool", "pinkish light→cool"); // light_4672286
// depth-aware: hue rendah yang SAMA tak boleh "cool" pada kulit gelap (ITA rendah)
ok(undertoneFromLab(8, 7, -35).undertone !== "cool", "deep skin hue rendah ≠ cool");
eq(undertoneFromLab(8, 7, 60).undertone, "cool", "hue rendah pada kulit terang = cool");

// white balance: sklera kekuningan (auto-WB HP hangat) → gain menaikkan biru,
// menggeser kulit ke arah lebih netral (b* turun)
const warmScleraGains = whiteBalanceGains([210, 200, 170]); // sklera harusnya putih tapi kuning
ok(warmScleraGains[2] > warmScleraGains[0], "gain biru > gain merah (koreksi hangat)");
const before = rgbToLab([200, 150, 110]);
const after = rgbToLab(applyGains([200, 150, 110], warmScleraGains));
ok(after.b < before.b, "WB koreksi menurunkan b* (kurang kuning)");

// kontras L*
eq(contrastLevel(70, 65), "low", "kontras rendah");
eq(contrastLevel(70, 30), "high", "kontras tinggi");
eq(contrastLevel(65, 30), "medium", "kontras medium");

if (fail) { console.error(`\n${fail} check gagal`); process.exit(1); }
console.log("semua color check lulus ✓");
