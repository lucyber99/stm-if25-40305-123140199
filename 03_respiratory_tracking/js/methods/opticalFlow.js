/**
 * methods/opticalFlow.js — METODE A (klasik): Lucas-Kanade optical flow pada ROI bahu (OpenCV.js).
 * Pengguna klik bahu kiri dan kanan; di tiap ROI dicari fitur sudut (Shi-Tomasi) lalu dilacak antar frame.
 * Gerak vertikal = median dy semua fitur (tahan outlier), dijumlahkan menjadi posisi kumulatif.
 */
const OPENCV_URL = 'https://docs.opencv.org/4.9.0/opencv.js';
const ROI_HALF = 30;        // setengah sisi ROI deteksi fitur (px) → ROI 60×60
const MAX_FEATURES = 30;    // maksimum fitur per bahu
const MIN_FEATURES = 6;     // di bawah ini → deteksi ulang fitur

let ready = false, loading = null;
const S = { rois: [], pts: [], prev: null, cum: 0, needInit: false, shW: 1 };

/**
 * Median sebuah larik angka.
 * @param {number[]} a
 * @returns {number}
 */
function median(a) { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; }

/**
 * Muat opencv.js (±8 MB) dan tunggu runtime siap.
 * @returns {Promise<void>}
 */
function loadOpenCV() {
  return new Promise((resolve, reject) => {
    if (window.cv && window.cv.Mat) { ready = true; return resolve(); }
    const done = () => { ready = true; resolve(); };
    const s = document.createElement('script');
    s.async = true; s.src = OPENCV_URL;
    s.onerror = () => reject(new Error('Gagal memuat OpenCV.js'));
    s.onload = () => {
      if (window.cv && typeof window.cv.then === 'function') window.cv.then(m => { window.cv = m; done(); });
      else if (window.cv && window.cv.Mat) done();
      else if (window.cv) window.cv.onRuntimeInitialized = done;
    };
    document.head.appendChild(s);
  });
}

export default {
  id: 'A',
  label: 'A · Klasik (Optical Flow)',
  /** Butuh dua klik: bahu kiri lalu bahu kanan. */
  needsClicks: true,

  /** Muat OpenCV.js sekali saja. @returns {Promise<void>} */
  load() { return ready ? Promise.resolve() : (loading = loading || loadOpenCV().catch(e => { loading = null; throw e; })); },

  /** Hapus ROI, fitur, frame sebelumnya, dan posisi kumulatif. */
  reset() {
    if (S.prev) S.prev.delete();
    Object.assign(S, { rois: [], pts: [], prev: null, cum: 0, needInit: false });
  },

  /**
   * Tambah titik ROI dari klik pengguna. Klik ketiga memulai ulang dari awal.
   * @param {number} x  Koordinat x pada kanvas proses (px).
   * @param {number} y  Koordinat y pada kanvas proses (px).
   */
  addClick(x, y) {
    if (S.rois.length >= 2) S.rois = [];
    S.rois.push({ x, y }); S.needInit = true; S.cum = 0;
  },

  /**
   * Proses satu frame: (re)deteksi fitur bila perlu, lacak dengan LK, hitung median dy.
   * @param {object} a
   * @param {CanvasRenderingContext2D} a.ctx  Kanvas yang sudah berisi frame video terbaru (dibaca pikselnya).
   * @param {boolean} a.usePre  true = blur Gaussian 5×5 sebelum tracking.
   * @param {number} a.W  Lebar kanvas proses.
   * @param {number} a.H  Tinggi kanvas proses.
   * @returns {{value:number|null, status?:string, warn?:boolean}}
   *   value = posisi vertikal kumulatif (px) dibagi jarak antar klik bahu.
   */
  step({ ctx, usePre, W, H }) {
    if (!ready) return { value: null, status: 'Memuat OpenCV.js (±8 MB)…' };
    const cv = window.cv;
    ctx.fillStyle = '#f59e0b';
    S.rois.forEach(r => { ctx.beginPath(); ctx.arc(r.x, r.y, 5, 0, 7); ctx.fill(); });
    if (S.rois.length < 2) return { value: null, status: S.rois.length ? 'Klik bahu kanan.' : 'Klik bahu kiri, lalu bahu kanan, pada video.' };

    const src = cv.matFromImageData(ctx.getImageData(0, 0, W, H));
    const gray = new cv.Mat(); cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY); src.delete();
    if (usePre) cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0);

    // (Re)deteksi fitur sudut di ROI sekitar tiap bahu
    if (S.needInit || S.pts.length < MIN_FEATURES) {
      S.pts = [];
      S.shW = Math.hypot(S.rois[0].x - S.rois[1].x, S.rois[0].y - S.rois[1].y) || 1;
      S.rois.forEach(r => {
        const rect = new cv.Rect(Math.max(0, Math.round(r.x - ROI_HALF)), Math.max(0, Math.round(r.y - ROI_HALF)), 2 * ROI_HALF, 2 * ROI_HALF);
        rect.width = Math.min(rect.width, W - rect.x); rect.height = Math.min(rect.height, H - rect.y);
        const mask = cv.Mat.zeros(H, W, cv.CV_8UC1); mask.roi(rect).setTo(new cv.Scalar(255));
        const c = new cv.Mat(); cv.goodFeaturesToTrack(gray, c, MAX_FEATURES, 0.01, 4, mask);
        for (let i = 0; i < c.rows; i++) S.pts.push([c.data32F[i * 2], c.data32F[i * 2 + 1]]);
        mask.delete(); c.delete();
      });
      S.needInit = false; if (S.prev) S.prev.delete(); S.prev = gray.clone(); gray.delete();
      return S.pts.length < MIN_FEATURES
        ? { value: null, status: 'Fitur terlalu sedikit di ROI. Klik ulang di area bahu yang bertekstur.', warn: true }
        : { value: null };
    }

    // Lucas-Kanade: lacak fitur dari frame sebelumnya ke frame sekarang
    const n = S.pts.length;
    const p0 = cv.matFromArray(n, 1, cv.CV_32FC2, S.pts.flat()), p1 = new cv.Mat(), st = new cv.Mat(), er = new cv.Mat();
    cv.calcOpticalFlowPyrLK(S.prev, gray, p0, p1, st, er, new cv.Size(21, 21), 3,
      new cv.TermCriteria(cv.TermCriteria_EPS | cv.TermCriteria_COUNT, 20, 0.03));
    const np = [], dys = [], dxs = [];
    for (let i = 0; i < n; i++) if (st.data[i] === 1) {
      const x = p1.data32F[i * 2], y = p1.data32F[i * 2 + 1];
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      np.push([x, y]); dxs.push(x - S.pts[i][0]); dys.push(y - S.pts[i][1]);
    }
    let value = null;
    if (np.length >= MIN_FEATURES) {
      const mdx = median(dxs), mdy = median(dys);
      S.cum += mdy; S.rois.forEach(r => { r.x += mdx; r.y += mdy; });   // ROI mengikuti gerak
      value = S.cum / S.shW;
    }
    S.pts = np;
    ctx.fillStyle = '#f59e0b'; np.forEach(p => { ctx.beginPath(); ctx.arc(p[0], p[1], 2, 0, 7); ctx.fill(); });
    S.prev.delete(); S.prev = gray; p0.delete(); p1.delete(); st.delete(); er.delete();
    return { value };
  }
};
