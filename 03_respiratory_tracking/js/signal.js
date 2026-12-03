/**
 * signal.js — pemrosesan sinyal napas (tidak bergantung pada metode tracking).
 * Alur: buffer {t,y} → resample seragam → detrend → high-pass → low-pass → jendela Hann → DFT → BPM.
 */
import { CFG } from './config.js';

/**
 * Resampling interpolasi linear ke grid waktu seragam (FPS webcam tidak konstan, DFT butuh jarak sampel tetap).
 * @param {{t:number,y:number}[]} buf  Sampel mentah, terurut menurut waktu t (detik).
 * @param {number} fs   Laju sampling keluaran (Hz).
 * @param {number} win  Panjang jendela yang diambil dari ujung terbaru buffer (detik).
 * @returns {Float64Array} Sinyal seragam sepanjang floor(win*fs) sampel.
 */
export function resample(buf, fs, win) {
  const tEnd = buf[buf.length - 1].t, n = Math.floor(win * fs), out = new Float64Array(n);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const t = tEnd - win + i / fs;
    while (j < buf.length - 2 && buf[j + 1].t < t) j++;
    const a = buf[j], c = buf[j + 1];
    const k = Math.min(Math.max((t - a.t) / ((c.t - a.t) || 1), 0), 1);
    out[i] = a.y + (c.y - a.y) * k;
  }
  return out;
}

/**
 * Moving average terpusat (jendela menyusut di tepi sinyal).
 * @param {ArrayLike<number>} x  Sinyal masukan.
 * @param {number} k  Lebar jendela dalam sampel.
 * @returns {Float64Array} Sinyal yang dihaluskan, panjang sama dengan x.
 */
export function movAvg(x, k) {
  const n = x.length, out = new Float64Array(n), h = k >> 1;
  for (let i = 0; i < n; i++) {
    let s = 0, c = 0;
    for (let j = Math.max(0, i - h); j <= Math.min(n - 1, i + h); j++) { s += x[j]; c++; }
    out[i] = s / c;
  }
  return out;
}

/**
 * Detrend linear: kurangi garis lurus hasil kuadrat terkecil (membuang tren/offset).
 * @param {ArrayLike<number>} x Sinyal masukan.
 * @returns {Float64Array} Sinyal tanpa tren linear.
 */
export function linDetrend(x) {
  const n = x.length; let sx = 0, sy = 0, sxy = 0, sxx = 0;
  for (let i = 0; i < n; i++) { sx += i; sy += x[i]; sxy += i * x[i]; sxx += i * i; }
  const m = (n * sxy - sx * sy) / (n * sxx - sx * sx), c = (sy - m * sx) / n;
  return Float64Array.from(x, (v, i) => v - (m * i + c));
}

/**
 * Preprocessing penuh: detrend linear → high-pass (kurangi moving average HP_SEC) → low-pass (moving average LP_SEC).
 * @param {ArrayLike<number>} x Sinyal seragam (sudah di-resample ke CFG.FS).
 * @returns {Float64Array} Sinyal yang sudah dibersihkan, siap dianalisis frekuensinya.
 */
export function preprocess(x) {
  let y = linDetrend(x);
  const base = movAvg(y, Math.round(CFG.HP_SEC * CFG.FS));
  y = y.map((v, i) => v - base[i]);
  return movAvg(y, Math.round(CFG.LP_SEC * CFG.FS));
}

/**
 * Cari frekuensi dominan pada band napas dengan DFT langsung (tanpa FFT, hanya ±120 frekuensi).
 * @param {ArrayLike<number>} x     Sinyal seragam.
 * @param {boolean} hann  true = kalikan jendela Hann (kurangi kebocoran spektrum); false = tanpa jendela.
 * @returns {{bpm:number, conf:number}} bpm = napas/menit; conf = daya puncak / total daya band (0..1).
 */
export function spectrum(x, hann) {
  const n = x.length, m = x.reduce((a, b) => a + b, 0) / n, y = new Float64Array(n);
  for (let i = 0; i < n; i++) y[i] = (x[i] - m) * (hann ? 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1)) : 1);
  let best = 0, bf = 0, tot = 0;
  for (let f = CFG.F_LO; f <= CFG.F_HI + 1e-9; f += CFG.F_STEP) {
    let re = 0, im = 0;
    for (let i = 0; i < n; i++) { const a = 2 * Math.PI * f * i / CFG.FS; re += y[i] * Math.cos(a); im -= y[i] * Math.sin(a); }
    const p = re * re + im * im; tot += p;
    if (p > best) { best = p; bf = f; }
  }
  return { bpm: bf * 60, conf: tot ? best / tot : 0 };
}

/**
 * Analisis lengkap dari buffer: dipanggil berkala oleh main.js.
 * @param {{t:number,y:number}[]} buf  Buffer sinyal posisi bahu (y sudah dinormalisasi lebar bahu).
 * @param {boolean} usePre  true = estimasi utama memakai preprocessing; false = sinyal mentah.
 * @returns {{span:number, ready:boolean, raw?:Float64Array, pre?:Float64Array,
 *            main?:{bpm:number,conf:number}, rawEst?:{bpm:number,conf:number}}}
 *   span = durasi data (detik); ready = data cukup (>= CFG.WIN_MIN); main = estimasi sesuai usePre;
 *   rawEst = estimasi tanpa preprocessing (untuk perbandingan sebelum/sesudah).
 */
export function analyze(buf, usePre) {
  if (buf.length < 20) return { span: 0, ready: false };
  const span = buf[buf.length - 1].t - buf[0].t;
  if (span < CFG.WIN_MIN) return { span, ready: false };
  const win = Math.min(CFG.WIN_MAX, Math.floor(span));
  const raw = resample(buf, CFG.FS, win), pre = preprocess(raw);
  const preEst = spectrum(pre, true), rawEst = spectrum(raw, false);
  return { span, ready: true, raw, pre, main: usePre ? preEst : rawEst, rawEst };
}
