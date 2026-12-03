/**
 * config.js — semua parameter pipeline dikumpulkan di satu tempat.
 * Ubah angka di sini untuk bereksperimen; file lain tidak perlu disentuh.
 */
export const CFG = {
  /** Lebar frame proses (px). Frame webcam diperkecil ke ukuran ini agar tracking cepat. */
  W: 320,
  /** Tinggi frame proses (px). */
  H: 240,
  /** Laju sampling seragam (Hz) setelah resampling. 10 Hz sudah jauh di atas batas Nyquist untuk napas (<0,7 Hz). */
  FS: 10,
  /** Jendela geser maksimum untuk estimasi laju napas (detik). */
  WIN_MAX: 30,
  /** Data minimum sebelum angka pertama ditampilkan (detik). Butuh beberapa siklus napas. */
  WIN_MIN: 15,
  /** Panjang moving average untuk high-pass / detrend (detik). Membuang drift lambat. */
  HP_SEC: 8,
  /** Panjang moving average untuk low-pass (detik). Membuang jitter cepat. */
  LP_SEC: 0.5,
  /** Batas bawah band napas (Hz) = 6 napas/menit. */
  F_LO: 0.1,
  /** Batas atas band napas (Hz) = 42 napas/menit. */
  F_HI: 0.7,
  /** Resolusi pencarian frekuensi pada DFT (Hz). */
  F_STEP: 0.005,
  /** Faktor exponential moving average untuk angka BPM di layar (0..1, makin kecil makin halus). */
  EMA: 0.3
};
