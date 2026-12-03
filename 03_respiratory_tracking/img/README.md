# Tugas 3: Respiratory Tracking dari Gerak Bahu

**Nama / NIM:** _(isi)_
**URL app:** https://USERNAME.github.io/NAMA-REPO/03_respiratory_tracking/
**Video demo:** _(isi link YouTube unlisted / Drive publik)_

App webcam live yang melacak naik-turun bahu, mengubahnya menjadi sinyal napas, dan menghitung laju napas (napas/menit). Ada dua metode yang bisa dipilih lewat tombol: **A (klasik, Lucas-Kanade optical flow)**, **B (pose, MediaPipe Pose Landmarker)**, dan **C (klasik, deteksi tepi Sobel pada tepi atas bahu)**. Semua pemrosesan berjalan di browser; video tidak disimpan dan tidak diunggah.

## Cara pakai
1. Buka URL app, klik **Mulai kamera**, izinkan akses kamera.
2. Duduk tegak, kedua bahu terlihat, jarak 60–100 cm, bernapas biasa.
3. Metode B langsung jalan. Untuk Metode A, klik bahu kiri lalu bahu kanan pada video. Untuk Metode C, klik tepat di tepi atas bahu (batas bahu dengan latar), kiri lalu kanan.
4. Tunggu ±15 detik sampai angka muncul. Checkbox "Preprocessing aktif" dipakai untuk membandingkan sebelum/sesudah.

## Struktur kode
```
03_respiratory_tracking/
├── index.html              # kerangka halaman
├── css/style.css           # tampilan
├── js/
│   ├── main.js             # UI, kamera, loop, buffer sinyal
│   ├── config.js           # semua parameter pipeline
│   ├── signal.js           # resample, detrend, filter, DFT, analisis BPM
│   ├── chart.js            # grafik sinyal real-time
│   └── methods/
│       ├── pose.js         # Metode B: MediaPipe Pose
│       ├── opticalFlow.js  # Metode A: Lucas-Kanade (OpenCV.js)
│       └── edge.js         # Metode C: deteksi tepi Sobel
└── img/
```
Setiap metode di `js/methods/` memakai antarmuka yang sama: `id`, `label`, `needsClicks`, `load()`, `reset()`, `addClick(x, y)`, dan `step({ctx, vid, t, usePre, W, H})` yang mengembalikan `{ value, status?, warn? }`. Untuk menambah metode baru, buat file baru di folder itu, impor dan daftarkan di `METHODS` pada `main.js`, lalu tambahkan satu tombol di `index.html`. Karena memakai ES module, app harus dibuka lewat HTTPS/server (bukan dobel-klik `index.html`); uji lokal dengan `python3 -m http.server`.

## Rancangan Pipeline

```mermaid
flowchart LR
  A[Webcam 320x240] --> B{Metode}
  B -->|A| C[Grayscale + blur<br/>LK optical flow di ROI bahu]
  B -->|B| D[MediaPipe Pose<br/>titik 11 dan 12]
  B -->|C| C2[Log-intensitas + blur 3x3<br/>Sobel Y di ROI bahu<br/>profil dirata-rata antar frame<br/>baris tepi terkuat, subpiksel]
  C2 --> F
  C --> E[Median dy semua fitur,<br/>dijumlahkan jadi posisi]
  D --> F[Rata-rata y kiri dan kanan]
  E --> G[Bagi lebar bahu]
  F --> G
  G --> H[Buffer + timestamp]
  H --> I[Resample 10 Hz<br/>jendela 15-30 dtk]
  I --> J[Detrend linear]
  J --> K[High-pass: kurangi moving avg 8 dtk]
  K --> L[Low-pass: moving avg 0,5 dtk]
  L --> M[Jendela Hann]
  M --> N[DFT 0,1-0,7 Hz]
  N --> O[Puncak spektrum x 60 = napas/menit<br/>lalu EMA 0,3]
```

| # | Langkah | Alasan | Kalau dibuang |
|---|---------|--------|---------------|
| 1 | Lacak **bahu** (bukan dada) | Terlihat jelas di webcam laptop dan ikut naik saat inhalasi | Sinyal sangat kecil atau tidak ada |
| 2 | Metode A: **median** dy semua fitur di ROI | Median tahan terhadap fitur yang meleset (outlier) dibanding rata-rata | Satu fitur salah melacak merusak sinyal |
| 2b | Metode C: **log-intensitas**, Sobel vertikal, profil gradien per baris dirata-rata antar frame (EMA 0,5), puncak dengan interpolasi parabola | Tepi atas bahu adalah transisi terang-gelap horizontal; rata-rata gradien sepanjang kolom ROI membuat puncaknya stabil dan subpiksel menangkap gerak < 1 piksel | Tanpa log, kontras siluet gelap (backlight) tenggelam di noise; tanpa rata-rata kolom/frame tepi mudah meloncat; tanpa subpiksel sinyal bertangga |
| 3 | Metode B: **rata-rata** bahu kiri dan kanan | Noise independen berkurang, gerak miring badan saling meniadakan | Sinyal lebih berisik |
| 4 | **Normalisasi lebar bahu** | Amplitudo jadi tidak bergantung jarak orang ke kamera | Nilai bergantung jarak, sulit dibandingkan antar orang |
| 5 | **Timestamp + resampling 10 Hz** | FPS webcam tidak konstan, DFT butuh sampel berjarak seragam | Frekuensi puncak bergeser/salah |
| 6 | **Detrend linear + high-pass (8 dtk)** | Membuang drift saat badan bergeser pelan, yang jauh lebih besar dari amplitudo napas | Drift mendominasi spektrum, puncak jatuh di batas 0,1 Hz |
| 7 | **Low-pass (0,5 dtk)** | Membuang jitter kamera dan getar tangan (> ±1 Hz) | Spektrum lebih berantakan |
| 8 | **Jendela Hann** | Mengurangi kebocoran spektrum akibat potongan jendela | Puncak palsu di sekitar puncak asli |
| 9 | **DFT hanya 0,1–0,7 Hz** | Napas manusia 6–42 napas/menit; di luar itu bukan napas | Puncak gerak badan atau noise ikut terpilih |
| 10 | **Jendela geser 15–30 dtk**, update 0,5 dtk | Perlu beberapa siklus napas untuk resolusi frekuensi cukup | Terlalu pendek: tidak akurat. Terlalu panjang: lambat bereaksi |
| 11 | **EMA 0,3** pada keluaran | Angka di layar tidak melompat-lompat | Angka berkedip |

> Catatan: catat sendiri di sini alasan dengan bahasamu, dan pastikan bisa menggambar diagram ini di papan saat crosscheck.

## Parameter penting
| Parameter | Nilai |
|---|---|
| Resolusi proses | 320×240 |
| Resampling | 10 Hz |
| Jendela estimasi | 15–30 dtk (geser) |
| Detrend high-pass | moving average 8 dtk |
| Low-pass | moving average 0,5 dtk |
| Band napas | 0,1–0,7 Hz |
| ROI Metode A | 60×60 px di sekitar klik, maks 30 fitur (Shi-Tomasi) per bahu |
| ROI Metode C | 61 px lebar × 51 px tinggi di sekitar klik; jendela mengikuti tepi (faktor 0,2); tepi valid jika puncak ≥ 1,6× median profil |
| LK | window 21×21, 3 level piramida |
| Model pose | `pose_landmarker_lite` |

## Uji mandiri
Hitung napas manual 1 menit sambil app berjalan, bandingkan dengan angka app di akhir menit. _(Ganti angka contoh di bawah dengan hasil ujimu sendiri.)_

| Napas | Manual | Metode A (pre) | Galat A | Metode B (pre) | Galat B | B tanpa pre |
|---|---|---|---|---|---|---|
| Pelan | _ | _ | _ | _ | _ | _ |
| Normal | _ | _ | _ | _ | _ | _ |
| Cepat | _ | _ | _ | _ | _ | _ |

### Sebelum vs sesudah preprocessing
Tempel tangkapan layar di `img/` (grafik kuning = mentah, hijau = setelah preprocessing, serta angka "Tanpa preprocessing").

![sebelum-sesudah](img/sebelum_sesudah.png)

## Kesimpulan
_(Isi: metode terbaik, preprocessing yang paling berpengaruh, dan alasan berdasarkan tabel ujimu.)_

## Keterbatasan
- Perlu cahaya cukup dan kedua bahu terlihat; gerak badan besar merusak estimasi.
- Metode C butuh kontras jelas antara bahu dan latar (latar polos paling baik); tepi lain di dekat bahu (kerah, rambut) bisa mengganggu.
- Metode A butuh area bahu bertekstur (baju polos membuat fitur sedikit) dan klik manual.
- Butuh ±15 detik sebelum angka pertama muncul.
- Resolusi frekuensi jendela 30 dtk sekitar 2 napas/menit.

## Privasi
Semua frame diproses di browser. Tidak ada video yang dikirim ke server atau disimpan. Model dan library diunduh dari CDN (jsDelivr, Google Storage, docs.opencv.org).

## Bagian yang dibantu AI
Kode app (UI, pemanggilan kamera, integrasi MediaPipe/OpenCV.js, grafik) dibantu AI. Rancangan pipeline di atas saya pahami dan jelaskan sendiri. _(Sesuaikan jika ada bagian yang kamu ubah.)_
