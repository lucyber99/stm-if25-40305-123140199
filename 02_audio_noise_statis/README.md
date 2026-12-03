# Tugas 2 — Analisis Sinyal Suara & Noise Statis

IF25-40305 · Sistem Teknologi Multimedia · Week 03

## Catatan perekaman
| | |
|---|---|
| Perangkat rekam | *(isi: tipe smartphone / laptop)* |
| Sumber noise statis | *(isi: kipas angin / AC / pompa air)* |
| Jarak mikrofon ke sumber | *(isi: mis. 0.7 m)* |
| Artikel yang dibaca | *(isi: judul + portal berita)* |
| Durasi rekaman | *(isi: detik)* |
| Laju sampel asli | *(isi: dari output notebook)* |

## Isi folder
- `tugas_audio_noise_statis.ipynb` — notebook (hasil eksekusi tersimpan)
- `tugas_audio_noise_statis.pdf` — ekspor PDF notebook
- `audio_original.wav` — rekaman asli (berita + noise statis)
- `audio_downsampled_naive.wav` — downsampling tanpa anti-aliasing
- `audio_downsampled_clean.wav` — resampling dengan anti-aliasing
- `requirements.txt` — pustaka yang dibutuhkan

## Cara menjalankan
```bash
pip install -r requirements.txt
jupyter notebook tugas_audio_noise_statis.ipynb   # Run All
```
File `audio_original.wav` harus berada di folder yang sama dengan notebook.

## Ekspor PDF
```bash
# opsi 1 (perlu LaTeX)
jupyter nbconvert --to pdf tugas_audio_noise_statis.ipynb
# opsi 2 (tanpa LaTeX)
pip install "nbconvert[webpdf]" && playwright install chromium
jupyter nbconvert --to webpdf tugas_audio_noise_statis.ipynb
```
Opsi lain: `jupyter nbconvert --to html ...`, buka HTML di browser, lalu Print → Save as PDF.
