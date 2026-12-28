'use strict';

const MAX_EDGE = 1600;
const JPEG_QUALITY = 0.82;
const STORE_KEY = 'fixloop.case.v1';

const CONFIG = window.FIXLOOP_CONFIG || { endpoint: '', key: '' };
const ENDPOINT = (CONFIG.endpoint || '').trim();
const SHARED_KEY = (CONFIG.key || '').trim();
const CASE_BASE = ENDPOINT.replace(/\/report\/?$/, '');
const POLL_MS = 25000;

const STATUS = {
  queued:  { label: 'Queued',        tone: 'wait'  },
  sending: { label: 'Sending',       tone: 'wait'  },
  sent:    { label: 'Sent',          tone: 'ok'    },
  ready:   { label: 'Report ready',  tone: 'ok'    },
  offline: { label: 'No signal',     tone: 'bad'   },
  refused: { label: 'Upload refused',tone: 'bad'   },
  down:    { label: 'Endpoint down', tone: 'bad'   },
  badreply:{ label: 'Bad reply',     tone: 'bad'   }
};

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
  uploadBtn: document.getElementById('uploadBtn'),
  shareBtn: document.getElementById('shareBtn'),
  downloadBtn: document.getElementById('downloadBtn'),
  copyBtn: document.getElementById('copyBtn'),
  sendErr: document.getElementById('sendErr'),
  reportPreview: document.getElementById('reportPreview'),
  handoffHint: document.getElementById('handoffHint'),
  caseBox: document.getElementById('caseBox'),
  caseNumber: document.getElementById('caseNumber'),
  caseStatus: document.getElementById('caseStatus'),
  caseNote: document.getElementById('caseNote'),
  reportText: document.getElementById('reportText'),
  retryBtn: document.getElementById('retryBtn'),
  clearBtn: document.getElementById('clearBtn'),
  noCaseHint: document.getElementById('noCaseHint')
};

const state = {
  photo: null,          // { blob, width, height, originalBytes }
  urgency: 'Normal',
  ref: makeRef(),
  caseRecord: null      // { id, status, note, report, createdAt, mode }
};

function makeRef() {
  const stamp = Date.now().toString(36).slice(-5).toUpperCase();
  const salt = Math.random().toString(36).slice(2, 5).toUpperCase();
  return 'FL-' + stamp + salt;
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

// ---------- case record ----------

function saveCase(record) {
  state.caseRecord = record;
  try {
    if (record) localStorage.setItem(STORE_KEY, JSON.stringify(record));
    else localStorage.removeItem(STORE_KEY);
  } catch (err) {
    /* Private mode can refuse storage; the app still works for this session. */
  }
  renderCase();
}

function loadCase() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.id !== 'string') return null;
    return parsed;
  } catch (err) {
    return null;
  }
}

function setStatus(record, key, note) {
  record.status = key;
  if (typeof note === 'string') record.note = note;
  saveCase(record);
}

function renderCase() {
  const record = state.caseRecord;
  show(els.caseBox, Boolean(record));
  show(els.noCaseHint, !record);
  if (!record) {
    show(els.reportText, false);
    show(els.retryBtn, false);
    show(els.clearBtn, false);
    return;
  }
  els.caseNumber.textContent = record.id;
  const meta = STATUS[record.status] || STATUS.queued;
  els.caseStatus.textContent = meta.label;
  els.caseStatus.dataset.tone = meta.tone;
  els.caseNote.textContent = record.note || '';
  const hasReport = Boolean(record.report && record.report.trim());
  els.reportText.textContent = hasReport ? record.report : '';
  show(els.reportText, hasReport);
  show(els.retryBtn, record.status === 'offline' || record.status === 'refused' ||
                    record.status === 'down' || record.status === 'badreply');
  show(els.clearBtn, true);
}

// ---------- photo ----------

async function downscale(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height);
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

// ---------- readiness ----------

function fieldsFilled() {
  return els.what.value.trim().length > 0 && els.where.value.trim().length > 0;
}

function ready() {
  return Boolean(state.photo) && fieldsFilled();
}

function refresh() {
  const ok = ready();
  show(els.uploadBtn, Boolean(ENDPOINT));
  els.uploadBtn.disabled = !ok;
  els.shareBtn.disabled = !ok;
  els.downloadBtn.disabled = !ok;
  els.copyBtn.disabled = !ok;
  els.handoffHint.textContent = ENDPOINT
    ? 'Send to us uploads the photo and the notes. You can also hand them over yourself with the share sheet.'
    : 'No receiving endpoint is set yet, so nothing is uploaded. The app prepares the photo and a short report and you send them yourself with your own share sheet or by saving the two files.';
  if (!ok) show(els.reportPreview, false);
}

els.what.addEventListener('input', refresh);
els.where.addEventListener('input', refresh);

// ---------- report text ----------

function buildReport(caseId) {
  const when = new Date();
  const lines = [
    '#fix',
    'FixLoop report ' + (caseId || state.ref),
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

function reportFile(caseId) {
  return new File([buildReport(caseId)], 'fixloop-report.txt', { type: 'text/plain' });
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

// ---------- upload ----------

function newCase(mode) {
  return {
    id: state.ref,
    status: 'queued',
    note: '',
    report: '',
    createdAt: new Date().toISOString(),
    mode: mode
  };
}

async function upload() {
  setError(els.sendErr, '');
  if (!ready() || !ENDPOINT) return;

  const record = state.caseRecord && state.caseRecord.mode === 'upload'
    ? state.caseRecord
    : newCase('upload');
  setStatus(record, 'queued', 'Waiting to upload.');
  setStatus(record, 'sending', 'Uploading.');

  if (navigator.onLine === false) {
    setStatus(record, 'offline', 'There is no signal. The report is kept on this phone; try again when you are back online.');
    return;
  }

  const body = new FormData();
  body.append('case', record.id);
  body.append('what', els.what.value.trim());
  body.append('where', els.where.value.trim());
  body.append('urgency', state.urgency);
  body.append('sent_at', new Date().toISOString());
  body.append('photo', photoFile());

  let response;
  try {
    response = await fetch(ENDPOINT, {
      method: 'POST',
      body: body,
      headers: SHARED_KEY ? { 'x-fixloop-key': SHARED_KEY } : {}
    });
  } catch (err) {
    const offline = navigator.onLine === false;
    setStatus(record,
      offline ? 'offline' : 'down',
      offline
        ? 'There is no signal. The report is kept on this phone; try again when you are back online.'
        : 'Could not reach the receiving end. It may be down, it may refuse requests from this page, or this phone may have no working connection.');
    return;
  }

  if (response.status >= 400 && response.status < 500) {
    setStatus(record, 'refused',
      'The receiving end refused the upload (HTTP ' + response.status + '). Nothing was stored there.');
    return;
  }
  if (response.status >= 500) {
    setStatus(record, 'down',
      'The receiving end failed while taking the upload (HTTP ' + response.status + '). Try again later.');
    return;
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch (err) {
    payload = null;
  }

  if (!payload || typeof payload !== 'object') {
    setStatus(record, 'badreply',
      'The receiving end answered with something the app cannot read, so it cannot confirm the report was taken.');
    return;
  }

  const serverCase = typeof payload.case === 'string' && payload.case.trim() ? payload.case.trim() : null;
  if (serverCase && serverCase !== record.id) {
    // The case number the receiving end assigned is the one that matters: it is
    // what the report comes back under, so the app adopts it.
    record.localId = record.id;
    record.id = serverCase;
  }
  record.note = '';
  const report = typeof payload.report === 'string' ? payload.report : '';
  if (report.trim()) {
    record.report = report;
    record.status = 'ready';
    saveCase(record);
  } else {
    record.status = 'sent';
    record.note = record.note || 'Received by us. The report comes back here when it is written.';
    saveCase(record);
    schedulePoll();
  }
}

// ---------- waiting for the report ----------

let pollTimer = null;

function schedulePoll() {
  if (pollTimer || !CASE_BASE) return;
  pollTimer = setInterval(() => { pollCase(); }, POLL_MS);
}

async function pollCase() {
  const record = state.caseRecord;
  if (!record || record.mode !== 'upload' || record.status !== 'sent' || !CASE_BASE) return;
  try {
    const response = await fetch(CASE_BASE + '/case/' + encodeURIComponent(record.id), {
      headers: SHARED_KEY ? { 'x-fixloop-key': SHARED_KEY } : {},
      cache: 'no-store'
    });
    if (!response.ok) return;
    const payload = await response.json();
    if (payload && payload.status === 'ready' && typeof payload.report === 'string' && payload.report.trim()) {
      record.report = payload.report;
      record.status = 'ready';
      record.note = 'The report is in.';
      saveCase(record);
      if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    }
  } catch (err) {
    /* A failed poll changes nothing; the case stays where it was. */
  }
}

// ---------- share-sheet handoff ----------

async function onShare() {
  setError(els.sendErr, '');
  if (!ready()) return;
  const record = state.caseRecord && state.caseRecord.mode === 'share'
    ? state.caseRecord
    : newCase('share');
  setStatus(record, 'queued', 'Prepared on this phone, not sent yet.');
  const files = [photoFile(), reportFile(record.id)];
  try {
    if (navigator.canShare && navigator.canShare({ files })) {
      await navigator.share({
        files,
        title: 'FixLoop report ' + record.id,
        text: 'What is broken: ' + els.what.value.trim() + ' | Where: ' + els.where.value.trim() + ' | Urgent: ' + state.urgency
      });
      setStatus(record, 'sent', 'Handed to your share sheet. The app cannot see whether it was delivered.');
      els.reportPreview.textContent = buildReport(record.id);
      show(els.reportPreview, true);
      return;
    }
    download(files[0], 'fixloop-photo.jpg');
    download(files[1], 'fixloop-report.txt');
    setStatus(record, 'sent', 'Saved both files. Send the photo and the report together so they match.');
    els.reportPreview.textContent = buildReport(record.id);
    show(els.reportPreview, true);
  } catch (err) {
    if (err && err.name === 'AbortError') {
      setStatus(record, 'queued', 'You closed the share sheet, so nothing was sent.');
      return;
    }
    setStatus(record, 'badreply', 'Sharing failed: ' + (err && err.message ? err.message : 'unknown error') + '. Use Save files instead.');
  }
}

function onDownload() {
  setError(els.sendErr, '');
  if (!ready()) return;
  const record = state.caseRecord && state.caseRecord.mode === 'share'
    ? state.caseRecord
    : newCase('share');
  download(photoFile(), 'fixloop-photo.jpg');
  download(reportFile(record.id), 'fixloop-report.txt');
  setStatus(record, 'sent', 'Saved both files. Send the photo and the report together so they match.');
  els.reportPreview.textContent = buildReport(record.id);
  show(els.reportPreview, true);
}

async function onCopy() {
  setError(els.sendErr, '');
  if (!ready()) return;
  const text = buildReport(state.caseRecord ? state.caseRecord.id : state.ref);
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

function onRetry() {
  const record = state.caseRecord;
  if (!record) return;
  if (record.mode === 'upload' && ENDPOINT && ready()) { upload(); return; }
  setError(els.sendErr, 'Fill the photo and the fields again, then send.');
}

function clearPhoto() {
  if (els.preview.dataset.url) {
    URL.revokeObjectURL(els.preview.dataset.url);
    delete els.preview.dataset.url;
  }
  els.preview.removeAttribute('src');
  state.photo = null;
  show(els.preview, false);
  show(els.shotEmpty, true);
  els.photoMeta.textContent = '';
  show(els.photoMeta, false);
  setError(els.photoErr, '');
}

function setUrgency(value) {
  state.urgency = value;
  for (const b of els.urgency.querySelectorAll('button')) {
    b.setAttribute('aria-checked', String(b.dataset.value === value));
  }
}

// Clear gives a clean slate: the case, its report, the photo, the notes and the
// urgency, back to the state the app starts in.
function onClear() {
  if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  saveCase(null);
  state.ref = makeRef();
  clearPhoto();
  els.what.value = '';
  els.where.value = '';
  setUrgency('Normal');
  els.camera.value = '';
  els.library.value = '';
  setError(els.sendErr, '');
  show(els.reportPreview, false);
  refresh();
}

els.uploadBtn.addEventListener('click', upload);
els.shareBtn.addEventListener('click', onShare);
els.downloadBtn.addEventListener('click', onDownload);
els.copyBtn.addEventListener('click', onCopy);
els.retryBtn.addEventListener('click', onRetry);
els.clearBtn.addEventListener('click', onClear);

// ---------- start ----------

state.caseRecord = loadCase();
renderCase();
refresh();
if (state.caseRecord && state.caseRecord.status === 'sent' && state.caseRecord.mode === 'upload') {
  pollCase();
  schedulePoll();
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {
      /* Offline caching is a bonus; the app still works while the page is open. */
    });
  });
}
