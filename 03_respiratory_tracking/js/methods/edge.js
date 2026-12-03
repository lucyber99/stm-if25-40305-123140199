/**
 * methods/edge.js — METODE C (klasik): deteksi tepi Sobel pada tepi atas bahu.
 * Pengguna klik tepi atas bahu kiri dan kanan. Per frame: log-intensitas (tahan backlight) → blur 3×3 →
 * Sobel vertikal → profil gradien per baris (dirata-rata sepanjang kolom ROI dan antar frame) →
 * baris dengan tepi terkuat (subpiksel, interpolasi parabola) = posisi bahu.
 */
const HX = 30;            // setengah lebar ROI (px) → 61 px
const HY = 25;            // setengah tinggi jendela pencarian (px) → 51 px
const FOLLOW = 0.2;       // seberapa cepat jendela mengikuti tepi (0..1)
const TEMPORAL = 0.5;     // bobot EMA profil antar frame
const MIN_PEAK = 3;       // gradien puncak minimum (satuan log)
const MIN_RATIO = 1.6;    // puncak harus >= 1,6× median profil

const S = { rois: [], shW: 1 };

export default {
  id: 'C',
  label: 'C · Deteksi Tepi (Sobel)',
  /** Butuh dua klik pada tepi atas bahu kiri dan kanan. */
  needsClicks: true,

  /** Tidak ada resource eksternal; langsung siap. @returns {Promise<void>} */
  load() { return Promise.resolve(); },

  /** Hapus ROI beserta profil tepi yang tersimpan. */
  reset() { S.rois = []; },

  /**
   * Tambah titik ROI dari klik pengguna. Klik ketiga memulai ulang dari awal.
   * @param {number} x  Koordinat x pada kanvas proses (px).
   * @param {number} y  Koordinat y pada kanvas proses (px).
   */
  addClick(x, y) {
    if (S.rois.length >= 2) S.rois = [];
    S.rois.push({ x, y });
    if (S.rois.length === 2) S.shW = Math.hypot(S.rois[0].x - S.rois[1].x, S.rois[0].y - S.rois[1].y) || 1;
  },

  /**
   * Proses satu frame dan cari posisi tepi atas tiap bahu.
   * @param {object} a
   * @param {CanvasRenderingContext2D} a.ctx  Kanvas berisi frame video terbaru (dibaca pikselnya, lalu digambari overlay).
   * @param {boolean} a.usePre  true = blur box 3×3 sebelum Sobel.
   * @param {number} a.W  Lebar kanvas proses.
   * @param {number} a.H  Tinggi kanvas proses.
   * @returns {{value:number|null, status?:string, warn?:boolean}}
   *   value = rata-rata posisi y tepi kiri-kanan (px, subpiksel) dibagi jarak antar klik bahu.
   */
  step({ ctx, usePre, W, H }) {
    ctx.fillStyle = '#c084fc';
    S.rois.forEach(r => { ctx.beginPath(); ctx.arc(r.x, r.y, 5, 0, 7); ctx.fill(); });
    if (S.rois.length < 2) return { value: null, status: S.rois.length ? 'Klik tepi atas bahu kanan.' : 'Klik tepi atas bahu kiri (batas bahu dan latar), lalu bahu kanan.' };

    // 1. Log-intensitas: Sobel mengukur kontras RELATIF, jadi siluet gelap saat backlight tetap punya gradien jelas
    const d = ctx.getImageData(0, 0, W, H).data, g = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) g[i] = 40 * Math.log(1 + 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]);
    // 2. Blur box 3×3 (opsional, bagian preprocessing)
    let s = g;
    if (usePre) {
      s = new Float32Array(W * H);
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        let a = 0; for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) a += g[(y + j) * W + x + k];
        s[y * W + x] = a / 9;
      }
    }

    const ey = [];
    for (const r of S.rois) {
      const cx = Math.round(r.x), cy = Math.round(r.y);
      const x0 = Math.max(2, cx - HX), x1 = Math.min(W - 3, cx + HX), y0 = Math.max(2, cy - HY), y1 = Math.min(H - 3, cy + HY);
      r.acc = r.acc || new Float32Array(H);
      for (let y = 0; y < H; y++) if (y < y0 || y > y1) r.acc[y] = 0;          // baris di luar jendela dilupakan
      // 3. Sobel vertikal, dirata-ratakan sepanjang kolom ROI, lalu EMA antar frame
      for (let y = y0; y <= y1; y++) {
        let sum = 0;
        for (let x = x0; x <= x1; x++)
          sum += Math.abs((s[(y + 1) * W + x - 1] + 2 * s[(y + 1) * W + x] + s[(y + 1) * W + x + 1]) - (s[(y - 1) * W + x - 1] + 2 * s[(y - 1) * W + x] + s[(y - 1) * W + x + 1]));
        const v = sum / (x1 - x0 + 1);
        r.acc[y] = r.acc[y] ? (1 - TEMPORAL) * r.acc[y] + TEMPORAL * v : v;
      }
      // 4. Baris dengan gradien terkuat + validasi (puncak harus menonjol dari median profil)
      let by = y0; for (let y = y0; y <= y1; y++) if (r.acc[y] > r.acc[by]) by = y;
      const seg = Array.from(r.acc.slice(y0, y1 + 1)).sort((p, q) => p - q), med = seg[seg.length >> 1] || 1e-6;
      if (by <= y0 || by >= y1 || r.acc[by] < MIN_PEAK || r.acc[by] / med < MIN_RATIO)
        return { value: null, status: 'Tepi bahu lemah. Klik tepat di batas bahu, tambah cahaya dari depan, atau kurangi cahaya dari belakang.', warn: true };
      // 5. Interpolasi parabola → posisi subpiksel
      const a = r.acc[by - 1], b = r.acc[by], c = r.acc[by + 1], den = a - 2 * b + c;
      const y = by + (den ? 0.5 * (a - c) / den : 0);
      ey.push(y);
      r.y += FOLLOW * (y - r.y);                                              // jendela mengikuti tepi pelan-pelan
      ctx.strokeStyle = '#c084fc'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
    }
    return { value: ((ey[0] + ey[1]) / 2) / S.shW };
  }
};
