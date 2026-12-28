'use strict';

const MAX_EDGE = 1600;
const JPEG_QUALITY = 0.82;

const els = {
  camera: document.getElementById('camera'),
  library: document.getElementById('library'),
  preview: document.getElementById('preview'),
  shotEmpty: document.getElementById('shotEmpty'),
  photoMeta: document.getElementById('photoMeta'),
  photoErr: document.getElementById('photoErr'),
  what: document.getElementById('what'),
  where: document.getElementById('where'),
  urgency: document.getElementById('urgency'),
  shareBtn: document.getElementById('shareBtn'),
  downloadBtn: document.getElementById('downloadBtn'),
  copyBtn: document.getElementById('copyBtn'),
  sendErr: document.getElementById('sendErr'),
  reportPreview: document.getElementById('reportPreview')
};

const state = {
  photo: null,          // { blob, width, height, originalBytes }
  urgency: 'Normal',
  ref: makeRef()
};

function makeRef() {
  return 'FL-' + Date.now().toString(36).slice(-5).toUpperCase();
}

function show(el, on) { el.hidden = !on; }

function setError(el, message) {
  if (message) { el.textContent = message; show(el, true); }
  else { el.textContent = ''; show(el, false); }
}

function humanBytes(bytes) {
  if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  return Math.max(1, Math.round(bytes / 1024)) + ' KB';
}

// Shrink on the phone: a 12 MP photo becomes at most 1600 px on its long edge.
async function downscale(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, width, height);
  if (bitmap.close) bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY));
  if (!blob) throw new Error('The photo could not be prepared.');
  return { blob, width, height, originalBytes: file.size };
}

async function handleFile(file) {
  setError(els.photoErr, '');
  if (!file) return;
  if (!file.type || !file.type.startsWith('image/')) {
    setError(els.photoErr, 'That file is not a photo. Pick an image.');
    return;
  }
  try {
    const photo = await downscale(file);
    state.photo = photo;
    const url = URL.createObjectURL(photo.blob);
    if (els.preview.dataset.url) URL.revokeObjectURL(els.preview.dataset.url);
    els.preview.dataset.url = url;
    els.preview.src = url;
    show(els.preview, true);
    show(els.shotEmpty, false);
    els.photoMeta.textContent =
      photo.width + ' x ' + photo.height + ' px, ' + humanBytes(photo.blob.size) +
      ' (was ' + humanBytes(photo.originalBytes) + ')';
    show(els.photoMeta, true);
  } catch (err) {
    state.photo = null;
    show(els.preview, false);
    show(els.shotEmpty, true);
    show(els.photoMeta, false);
    setError(els.photoErr, 'That photo could not be read: ' + (err && err.message ? err.message : 'unknown error'));
  }
  refresh();
}

function onPick(event) {
  const file = event.target.files && event.target.files[0];
  // Reset so picking the same file twice still fires a change event.
  event.target.value = '';
  handleFile(file);
}

els.camera.addEventListener('change', onPick);
els.library.addEventListener('change', onPick);

els.urgency.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-value]');
  if (!button) return;
  state.urgency = button.dataset.value;
  for (const b of els.urgency.querySelectorAll('button')) {
    b.setAttribute('aria-checked', String(b === button));
  }
});

function fieldsFilled() {
  return els.what.value.trim().length > 0 && els.where.value.trim().length > 0;
}

function ready() {
  return Boolean(state.photo) && fieldsFilled();
}

function refresh() {
  const ok = ready();
  els.shareBtn.disabled = !ok;
  els.downloadBtn.disabled = !ok;
  els.copyBtn.disabled = !ok;
  if (!ok) show(els.reportPreview, false);
}

els.what.addEventListener('input', refresh);
els.where.addEventListener('input', refresh);

function buildReport() {
  const when = new Date();
  const lines = [
    '#fix',
    'FixLoop report ' + state.ref,
    'Sent: ' + when.toLocaleString(),
    '',
    'What is broken: ' + els.what.value.trim(),
    'Where it is: ' + els.where.value.trim(),
    'How urgent: ' + state.urgency,
    '',
    'Photo: fixloop-photo.jpg'
  ];
  if (state.photo) {
    lines.push('Photo size: ' + state.photo.width + ' x ' + state.photo.height + ' px, ' +
      humanBytes(state.photo.blob.size) + ' after shrinking on the phone');
  }
  lines.push('', 'Assessment: not done by the app. It is done by the people you send this to.');
  return lines.join('\n');
}

function photoFile() {
  return new File([state.photo.blob], 'fixloop-photo.jpg', { type: 'image/jpeg' });
}

function reportFile() {
  return new File([buildReport()], 'fixloop-report.txt', { type: 'text/plain' });
}

function download(blobOrFile, name) {
  const url = URL.createObjectURL(blobOrFile);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function onShare() {
  setError(els.sendErr, '');
  if (!ready()) return;
  const files = [photoFile(), reportFile()];
  try {
    if (navigator.canShare && navigator.canShare({ files })) {
      await navigator.share({
        files,
        title: 'FixLoop report ' + state.ref,
        text: 'What is broken: ' + els.what.value.trim() + ' | Where: ' + els.where.value.trim() + ' | Urgent: ' + state.urgency
      });
      show(els.reportPreview, false);
      els.reportPreview.textContent = buildReport();
      show(els.reportPreview, true);
      return;
    }
    // No share sheet with files: fall back to saving both, side by side.
    download(files[0], 'fixloop-photo.jpg');
    download(files[1], 'fixloop-report.txt');
    els.reportPreview.textContent = buildReport();
    show(els.reportPreview, true);
    setError(els.sendErr, 'This browser has no share sheet for files, so both files were saved. Send the photo and the report together.');
  } catch (err) {
    if (err && err.name === 'AbortError') return; // the person closed the share sheet
    setError(els.sendErr, 'Sharing failed: ' + (err && err.message ? err.message : 'unknown error') + '. Use Save files instead.');
  }
}

function onDownload() {
  setError(els.sendErr, '');
  if (!ready()) return;
  download(photoFile(), 'fixloop-photo.jpg');
  download(reportFile(), 'fixloop-report.txt');
  els.reportPreview.textContent = buildReport();
  show(els.reportPreview, true);
  setError(els.sendErr, 'Saved both files. Send the photo and the report together so they match.');
}

async function onCopy() {
  setError(els.sendErr, '');
  if (!ready()) return;
  const text = buildReport();
  try {
    await navigator.clipboard.writeText(text);
    els.reportPreview.textContent = text;
    show(els.reportPreview, true);
    setError(els.sendErr, 'Report text copied. The photo still has to be attached by hand.');
  } catch (err) {
    els.reportPreview.textContent = text;
    show(els.reportPreview, true);
    setError(els.sendErr, 'Copying was blocked. Select the text below and copy it.');
  }
}

els.shareBtn.addEventListener('click', onShare);
els.downloadBtn.addEventListener('click', onDownload);
els.copyBtn.addEventListener('click', onCopy);

refresh();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {
      /* Offline caching is a bonus; the app still works while the page is open. */
    });
  });
}
