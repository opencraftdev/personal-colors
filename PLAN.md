# PLAN — ColorImaji

> **Nama produk: "ColorImaji"** — *color* + *imaji* (imajinasi/citra). Singkat, bilingual, gampang jadi domain (`colorimaji.com`), dan nyambung ke tema langit-berawan = ruang imajinasi.

## 1. Apa ini

Web app satu tujuan: **upload selfie / foto OOTD → langsung dapat analisis personal colors** yang detail — season, undertone, palet warna terbaik, panduan makeup, metal perhiasan, warna hijab/outfit, dan warna yang harus dihindari. Seperti report "Makeup & Accessories Analysis" di referensi, tapi jadi komponen web interaktif yang lebih detail, bukan gambar statis.

Tanpa login, tanpa database di v1. Upload → analisis → hasil → download/share.

## 2. User flow

```
Landing (hero langit berawan)
   │  drag-drop / pilih foto (selfie atau OOTD)
   ▼
Analyzing (foto "naik ke awan", progress dengan copy imajinatif)
   │  API route → Claude vision, structured JSON
   ▼
Result page (report interaktif, komponen per seksi)
   │
   ├── Download sebagai gambar (report card)
   └── Analisis foto lain
```

Satu halaman saja (SPA-feel): hero → hasil muncul menggantikan hero. Tidak perlu routing rumit.

## 3. Fitur

### MVP
- Upload foto (drag-drop + file picker + kamera di mobile), validasi tipe/ukuran, kompres di client sebelum kirim.
- Analisis via **Claude API (vision + structured output)** — satu API route. Output JSON dengan skema tetap (lihat §6).
- **Result report** interaktif (lebih detail dari referensi):
  1. **Season card** — mis. "Warm Autumn · Light to Medium", deskripsi singkat + confidence.
  2. **Analisis wajah** — skin tone, undertone (warm/cool/neutral), kontras, warna mata & rambut/hijab yang terdeteksi.
  3. **Palet utama** — 10–12 swatch warna terbaik, tiap swatch ada nama + hex, bisa di-klik untuk copy hex.
  4. **Warna dihindari** — 4–6 swatch + alasan satu kalimat.
  5. **Makeup guide** — eyeshadow, blush, lipstick (masing-masing 4–6 swatch, dikelompokkan day/night).
  6. **Metals & aksesoris** — gold vs silver vs rose gold, mana yang best match.
  7. **Hijab / outfit palette** — kombinasi warna siap pakai (3 kombinasi outfit, tiap kombinasi 3–4 warna).
  8. **Neutrals & tas** — warna netral basic yang aman.
- **Download report** sebagai PNG (render komponen ke canvas) — supaya bisa disimpan/di-share kayak referensi.
- Responsive sampai mobile (mayoritas user upload selfie dari HP).

### Nanti (bukan sekarang)
- Simpan riwayat analisis (Supabase) + login.
- Share link publik hasil analisis.
- Rekomendasi produk makeup nyata (affiliate).
- Perbandingan 2 foto / re-analisis dengan pencahayaan beda.

## 4. Design direction — "langit imajinasi"

Tema dari referensi: langit biru lembut, awan, panel glass mengambang, terang dan airy. Bukan cream-terracotta, bukan dark-mode-acid — ini **daylight dream**.

### Tokens

**Warna** (4–6 inti; palet hasil analisis datang dari API, bukan dari token):

| Token | Hex | Peran |
|---|---|---|
| `langit` | `#B9D4F0` | Sky gradient atas, latar hero |
| `awan` | `#FBFDFF` | Cloud white, permukaan kartu |
| `kabut` | `#E4EDF8` | Glass panel tint, border lembut |
| `tinta` | `#1E2A3A` | Teks utama (deep blue-ink, bukan hitam) |
| `senja` | `#F2B8A0` | Aksen hangat — CTA, highlight, sentuhan matahari sore di awan |
| `ungu-mimpi` | `#B7A8E0` | Aksen sekunder tipis — gradient shimmer, state fokus |

**Typography:**
- Display: **Fraunces** (soft "wonky" serif, optical size besar — plush & imajinatif, dipakai hemat: headline hero + judul season).
- Body: **Figtree** — bersih, ramah, tidak se-default Inter.
- Utility: **JetBrains Mono** — khusus label hex di swatch (hex adalah "data" produk ini, layak dapat perlakuan khusus).

**Layout:** hero satu layar penuh — headline besar di tengah langit, dropzone berbentuk **panel glass mengambang di antara awan** (seperti referensi cloud storage). Hasil analisis = kartu-kartu glass yang tersusun vertikal, tiap seksi satu kartu.

```
┌──────────────────────────────────────┐
│        ☁      langit gradient    ☁   │
│      Warna-mu ada di imajinasimu     │  ← Fraunces, besar
│   Upload selfie, temukan season-mu   │
│      ┌───────────────────────┐       │
│  ☁   │   [glass dropzone]    │   ☁   │  ← signature area
│      │  foto → naik ke awan  │       │
│      └───────────────────────┘       │
│   ☁          (awan drift pelan)      │
└──────────────────────────────────────┘
```

**Signature element — "swatch awan":** semua swatch warna hasil analisis dirender sebagai **awan kecil** (blob organik ber-blur lembut), bukan kotak/lingkaran. Palet personal user literally jadi langit penuh awan berwarna di atas kartu season — satu elemen yang bikin report ini tidak mungkin ketuker dengan tools personal color lain. Hover → awan mengembang sedikit + hex muncul; klik → copy.

**Motion (hemat, satu momen orkestrasi):** saat analisis selesai, awan-awan putih hero perlahan **ter-tint jadi warna palet user** lalu turun menyusun diri jadi seksi palet. Selain itu hanya drift awan ambient sangat pelan + hover micro. `prefers-reduced-motion` → semua drift mati.

## 5. Tech stack

- **Next.js 15 (App Router) + Tailwind CSS 4** — satu app, satu API route.
- **Claude API** (`claude-sonnet-4-6`, vision + tool/structured output) untuk analisis. Prompt sistem berisi rubrik personal color analysis (12-season Korean system).
- **html-to-image** untuk download report PNG.
- Tanpa DB, tanpa auth, tanpa state management library — React state cukup.
- Deploy: Vercel. Env: `ANTHROPIC_API_KEY`.

## 6. Kontrak API

`POST /api/analyze` — body: image (base64, sudah dikompres client ≤ ~1MB).

Respons (structured output dari Claude, skema di-enforce via tool schema):

```jsonc
{
  "season": "warm-autumn",            // 12-season
  "seasonLabel": "Warm Autumn",
  "subtype": "Light to Medium",
  "confidence": 0.86,
  "analysis": {
    "skinTone": { "label": "Warm beige", "hex": "#C89F82" },
    "undertone": "warm",
    "contrast": "medium",
    "eyeColor": { "label": "Dark brown", "hex": "#3B2A20" }
  },
  "bestColors":   [{ "name": "Terracotta", "hex": "#C96F4A" }, ...],   // 10-12
  "avoidColors":  [{ "name": "Icy blue", "hex": "#BFE0F0", "reason": "..." }, ...],
  "makeup": {
    "eyeshadow": [...], "blush": [...], "lipstick": [...]              // swatch + day/night tag
  },
  "metals": { "best": "gold", "notes": "..." },
  "outfits": [{ "title": "Everyday warm", "colors": [...] }, ...],     // 3 kombinasi
  "neutrals": [...],
  "summary": "2-3 kalimat personal, hangat, bahasa Indonesia"
}
```

Error: foto tidak ada wajah / terlalu gelap → respons `{ "error": "no-face", "message": "..." }`, UI kasih arahan konkret ("coba foto dengan cahaya alami, wajah terlihat jelas").

**Privasi:** foto tidak disimpan di mana pun — dikirim ke API, dianalisis, selesai. Tulis ini jelas di UI (satu kalimat di bawah dropzone).

## 7. Urutan kerja

1. **Scaffold** — Next.js + Tailwind + font + token warna. Hero statis dengan awan.
2. **API route** — prompt + schema Claude, test dengan beberapa foto contoh.
3. **Result components** — 8 seksi report + swatch-awan + copy-hex.
4. **Upload flow** — dropzone, kompresi client, state analyzing dengan animasi awan.
5. **Polish** — download PNG, motion orkestrasi, reduced-motion, mobile pass.
6. **Deploy** ke Vercel.

Tiap langkah bisa di-ship dan dilihat hasilnya sebelum lanjut.
