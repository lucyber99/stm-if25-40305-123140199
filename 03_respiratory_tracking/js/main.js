/**
 * main.js — penghubung: UI, kamera, loop utama, buffer sinyal.
 * Tidak berisi algoritma tracking (lihat js/methods/*) maupun pemrosesan sinyal (js/signal.js).
 */
import { CFG } from './config.js';
import { analyze } from './signal.js';
import { drawChart } from './chart.js';
import pose from './methods/pose.js';
import flow from './methods/opticalFlow.js';
import edge from './methods/edge.js';

/** Daftar metode tracking. Untuk menambah metode baru: buat file di js/methods/, impor di sini, dan daftarkan. */
const METHODS = { B: pose, A: flow, C: edge };
const { W, H } = CFG;
const $ = id => document.getElementById(id);

const vid = document.createElement('video'); vid.playsInline = true; vid.muted = true;
const cvs = $('video'), ctx = cvs.getContext('2d', { willReadFrequently: true });
const chart = $('chart');

let method = METHODS.B, usePre = true, camOn = false;
let buf = [], bpmSmooth = null, lastEst = 0, frames = 0, fpsT = performance.now();
let methodMsg = null, analysisMsg = null, shownText = '';

/**
 * Tampilkan teks status (hanya menyentuh DOM jika teksnya berubah).
 * @param {string} text  Pesan untuk pengguna.
 * @param {boolean} [warn] true = tampil merah.
 */
function setStatus(text, warn) {
  if (text === shownText) return;
  $('status').textContent = text; $('status').className = warn ? 'warn' : ''; shownText = text;
}

/** Pilih pesan status: peringatan metode > pesan analisis > "Tracking…". */
function refreshStatus() {
  const m = methodMsg || analysisMsg || { text: 'Tracking…' };
  setStatus(m.text, m.warn);
}

/**
 * Tambah satu sampel ke buffer dan buang yang lebih tua dari jendela maksimum + 10 detik.
 * @param {number} t  Waktu (detik).
 * @param {number} y  Posisi vertikal bahu ternormalisasi.
 */
function push(t, y) {
  buf.push({ t, y });
  while (buf.length > 2 && buf[buf.length - 1].t - buf[0].t > CFG.WIN_MAX + 10) buf.shift();
}

/** Kosongkan buffer, estimasi, dan state semua metode. */
function resetAll() {
  buf = []; bpmSmooth = null; analysisMsg = null; methodMsg = null;
  Object.values(METHODS).forEach(m => m.reset());
  ['bpm', 'bpmRaw', 'conf'].forEach(id => { $(id).textContent = '--'; });
}

/**
 * Ganti metode tracking: reset, tandai tombol aktif, lalu muat resource metode (model/library).
 * @param {'A'|'B'|'C'} id  Kode metode.
 */
function setMethod(id) {
  method = METHODS[id];
  Object.keys(METHODS).forEach(k => $('m' + k).classList.toggle('on', k === id));
  resetAll();
  if (camOn) method.load().catch(e => setStatus('Gagal memuat metode: ' + e.message, true));
}

/** Minta izin webcam, mulai video, muat metode aktif, dan jalankan loop. */
async function startCam() {
  try {
    vid.srcObject = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' }, audio: false });
    await vid.play(); camOn = true;
    $('btnCam').textContent = 'Kamera aktif'; $('btnCam').disabled = true;
    method.load().catch(e => setStatus('Gagal memuat metode: ' + e.message, true));
    requestAnimationFrame(loop);
  } catch (e) { setStatus('Kamera tidak bisa dibuka: izinkan akses kamera di browser, dan buka lewat HTTPS.', true); }
}

/** Hitung estimasi laju napas dari buffer dan perbarui angka, status, dan grafik. */
function estimate() {
  const a = analyze(buf, usePre);
  $('span').textContent = a.span.toFixed(0) + ' dtk';
  if (!a.ready) { analysisMsg = a.span > 0 ? { text: `Mengumpulkan data… ${a.span.toFixed(0)}/${CFG.WIN_MIN} dtk. Bernapas biasa.` } : null; return; }
  bpmSmooth = bpmSmooth == null ? a.main.bpm : bpmSmooth + CFG.EMA * (a.main.bpm - bpmSmooth);
  $('bpm').textContent = bpmSmooth.toFixed(1);
  $('bpmRaw').textContent = a.rawEst.bpm.toFixed(1);
  $('conf').textContent = (a.main.conf * 100).toFixed(0) + '%';
  analysisMsg = a.main.conf < 0.12 ? { text: 'Sinyal napas lemah. Duduk lebih diam dan pastikan bahu terlihat jelas.', warn: true } : null;
  drawChart(chart, a.raw, a.pre);
}

/** Loop utama (tiap frame): gambar video → jalankan metode → simpan sampel → estimasi tiap 0,5 dtk. */
function loop() {
  requestAnimationFrame(loop);
  if (!camOn || vid.readyState < 2) return;
  const t = performance.now() / 1000;
  ctx.drawImage(vid, 0, 0, W, H);
  const res = method.step({ ctx, vid, t, usePre, W, H });
  if (res.value != null) push(t, res.value);
  methodMsg = res.status ? { text: res.status, warn: res.warn } : null;
  if (t - lastEst > 0.5) { lastEst = t; estimate(); }
  refreshStatus();
  frames++; const now = performance.now();
  if (now - fpsT > 1000) { $('fps').textContent = (frames * 1000 / (now - fpsT)).toFixed(0); frames = 0; fpsT = now; }
}

/* ====== Event UI ====== */
$('btnCam').onclick = startCam;
$('btnReset').onclick = resetAll;
$('chkPre').onchange = e => { usePre = e.target.checked; };
Object.keys(METHODS).forEach(k => { $('m' + k).onclick = () => setMethod(k); });

/** Klik pada video: teruskan ke metode yang butuh titik manual (A dan C), lalu kosongkan buffer. */
cvs.addEventListener('click', e => {
  if (!camOn || !method.needsClicks) return;
  const r = cvs.getBoundingClientRect();
  method.addClick((e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height);
  buf = []; bpmSmooth = null; analysisMsg = null;
});
