/**
 * chart.js — menggambar grafik sinyal napas real-time di <canvas>.
 */
import { CFG } from './config.js';

/**
 * Gambar sinyal mentah (kuning) dan sinyal hasil preprocessing (hijau), masing-masing dinormalisasi z-score.
 * Naik di layar = bahu naik (sumbu y gambar dibalik).
 * @param {HTMLCanvasElement} canvas  Kanvas tujuan.
 * @param {ArrayLike<number>} raw  Sinyal mentah (hasil resample).
 * @param {ArrayLike<number>} pre  Sinyal setelah preprocessing.
 * @returns {void}
 */
export function drawChart(canvas, raw, pre) {
  const c = canvas.getContext('2d'), w = canvas.width, h = canvas.height, N = CFG.WIN_MAX * CFG.FS - 1;
  c.fillStyle = '#0b0f14'; c.fillRect(0, 0, w, h);
  /** Gambar satu garis; col = warna, lw = tebal garis. */
  const line = (x, col, lw) => {
    const m = x.reduce((a, b) => a + b, 0) / x.length;
    const sd = Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / x.length) || 1;
    c.strokeStyle = col; c.lineWidth = lw; c.beginPath();
    for (let i = 0; i < x.length; i++) {
      const px = i / N * w + (w - x.length / N * w), py = h / 2 - ((x[i] - m) / sd) * (h / 6);   // nilai besar = naik di layar
      i ? c.lineTo(px, py) : c.moveTo(px, py);
    }
    c.stroke();
  };
  line(Array.from(raw, v => -v), '#f59e0b66', 1.5);
  line(Array.from(pre, v => -v), '#5eead4', 2.5);
}
