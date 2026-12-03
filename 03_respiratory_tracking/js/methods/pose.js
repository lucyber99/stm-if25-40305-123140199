/**
 * methods/pose.js — METODE B: landmark pose (MediaPipe Pose Landmarker).
 *
 * Semua metode tracking memakai antarmuka yang sama:
 *   id, label, needsClicks, load(), reset(), addClick(x,y), step(args) → { value, status?, warn? }
 * value = posisi vertikal bahu yang sudah dinormalisasi lebar bahu (null jika frame ini tidak valid).
 */
import { PoseLandmarker, FilesetResolver } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs";

const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
let pose = null, loading = null;

export default {
  id: 'B',
  label: 'B · Pose (MediaPipe)',
  /** Metode ini otomatis, tidak perlu klik manual. */
  needsClicks: false,

  /**
   * Muat model pose (sekali saja; aman dipanggil berulang). Mencoba GPU dulu, jatuh ke CPU jika gagal.
   * @returns {Promise<void>}
   */
  async load() {
    if (pose) return;
    if (!loading) loading = (async () => {
      const fs = await FilesetResolver.forVisionTasks(WASM);
      const make = delegate => PoseLandmarker.createFromOptions(fs, {
        baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numPoses: 1
      });
      try { pose = await make('GPU'); } catch (e) { pose = await make('CPU'); }
    })().catch(e => { loading = null; throw e; });
    await loading;
  },

  /** Tidak ada state yang perlu direset. */
  reset() {},

  /** Tidak dipakai (metode otomatis). */
  addClick() {},

  /**
   * Proses satu frame: ambil landmark bahu kiri (11) dan kanan (12).
   * @param {object} a
   * @param {CanvasRenderingContext2D} a.ctx  Kanvas video untuk menggambar titik bahu.
   * @param {HTMLVideoElement} a.vid  Elemen video webcam (sumber frame untuk MediaPipe).
   * @param {number} a.W  Lebar kanvas proses (px).
   * @param {number} a.H  Tinggi kanvas proses (px).
   * @returns {{value:number|null, status?:string, warn?:boolean}}
   *   value = y rata-rata kedua bahu dibagi lebar bahu (normalisasi jarak kamera).
   */
  step({ ctx, vid, W, H }) {
    if (!pose) return { value: null, status: 'Memuat model pose…' };
    const r = pose.detectForVideo(vid, performance.now());
    const lm = r.landmarks && r.landmarks[0];
    if (!lm || lm[11].visibility < 0.5 || lm[12].visibility < 0.5)
      return { value: null, status: 'Kedua bahu belum terlihat. Mundur sedikit dan tegakkan badan.', warn: true };
    const a = lm[11], b = lm[12];
    const shoulderW = Math.hypot(a.x - b.x, a.y - b.y) || 1e-3;      // lebar bahu (satuan ternormalisasi)
    ctx.fillStyle = '#5eead4';
    [a, b].forEach(p => { ctx.beginPath(); ctx.arc(p.x * W, p.y * H, 5, 0, 7); ctx.fill(); });
    return { value: ((a.y + b.y) / 2) / shoulderW };
  }
};
