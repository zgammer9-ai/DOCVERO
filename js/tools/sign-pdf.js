/**
 * DOCVERO Sign PDF
 * Add a signature image (uploaded or drawn) to a PDF page.
 * 100% client-side. Note: this places a signature image on the page;
 * it is not a cryptographic digital signature.
 */

import { formatBytes, createDropzone } from '../ui/dropzone.js';
import { Toast } from '../ui/toast.js';
import { loadPdfLib, loadPdfJs } from '../ui/lazy-vendor.js';
import { trackToolDownload } from '../ui/analytics.js';

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function initSignPdf(containerEl) {
  let pdfFile = null;
  let pdfBytes = null; // Uint8Array copy kept for pdf-lib
  let pdfDoc = null; // pdf.js document for preview
  let pageCount = 0;
  let selectedPage = 1;
  let pageWidthPt = 0;
  let pageHeightPt = 0;
  let position = 'bottom-right'; // 'bottom-right' | 'bottom-left' | 'center'
  let sizePct = 30; // signature width as % of page width
  let sigMode = 'upload'; // 'upload' | 'draw'
  let penColor = '#111111';
  let signature = null; // { dataUrl, aspect (w/h), source: 'upload'|'draw' }
  let renderToken = 0;

  const MARGIN_PT = 36;

  renderView();

  function headerHtml() {
    return `
      <div class="tool-header-section">
        <div class="breadcrumbs">
          <a href="/">Home</a>
          <span class="separator">/</span>
          <a href="/pdf-tools">PDF Tools</a>
          <span class="separator">/</span>
          <span>Sign PDF</span>
        </div>
        <h1 class="tool-main-heading">
          Sign PDF
          <span class="badge badge-local">Processed locally in browser</span>
        </h1>
        <p class="tool-subheading">Add your signature to a PDF — upload a signature image or draw one with your mouse or finger, place it on the page and download. Your PDF never leaves your device.</p>
      </div>
    `;
  }

  function stepHeading(num, title) {
    return `
      <h2 style="font-size: var(--text-lg, 1.125rem); margin: var(--space-6) 0 var(--space-3); display: flex; align-items: center; gap: var(--space-2);">
        <span style="display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; border-radius: 50%; background: var(--accent, #0f766e); color: #fff; font-size: var(--text-sm); flex-shrink: 0;">${num}</span>
        ${title}
      </h2>
    `;
  }

  function renderView() {
    containerEl.innerHTML = `
      ${headerHtml()}

      <div class="tool-workspace">
        ${stepHeading(1, 'Upload your PDF')}
        <div id="pdf-dropzone-area"></div>
        <div id="pdf-file-info"></div>

        ${stepHeading(2, 'Add your signature')}
        <div class="segmented-control" id="sig-mode-control" style="margin-bottom: var(--space-4);">
          <button type="button" class="segmented-btn ${sigMode === 'upload' ? 'active' : ''}" data-mode="upload">Upload Image</button>
          <button type="button" class="segmented-btn ${sigMode === 'draw' ? 'active' : ''}" data-mode="draw">Draw Signature</button>
        </div>

        <div id="sig-upload-panel" style="${sigMode === 'upload' ? '' : 'display: none;'}">
          <div style="display: flex; flex-wrap: wrap; gap: var(--space-3); align-items: center;">
            <label class="btn btn-secondary" for="input-sig-file" style="cursor: pointer;">Choose signature image</label>
            <input type="file" id="input-sig-file" accept="image/png,image/jpeg" style="display: none;" />
            <span id="sig-upload-name" style="font-size: var(--text-sm); color: var(--text-muted);">No image chosen</span>
          </div>
          <div id="sig-upload-preview" style="margin-top: var(--space-3);"></div>
          <p style="font-size: var(--text-sm); color: var(--text-muted); margin-top: var(--space-2);">PNG or JPG. The white paper background is removed automatically, so a photo or scan of your signature will blend into the page without a white box.</p>
        </div>

        <div id="sig-draw-panel" style="${sigMode === 'draw' ? '' : 'display: none;'}">
          <canvas id="sig-pad" width="900" height="360" style="width: 100%; max-width: 560px; height: auto; aspect-ratio: 5 / 2; display: block; background: #ffffff; border: 1px dashed var(--border-strong, #9ca3af); border-radius: var(--radius-md, 8px); touch-action: none; cursor: crosshair;"></canvas>
          <div style="display: flex; flex-wrap: wrap; gap: var(--space-3); align-items: center; margin-top: var(--space-3);">
            <div class="segmented-control" id="pen-color-control">
              <button type="button" class="segmented-btn ${penColor === '#111111' ? 'active' : ''}" data-color="#111111">Black pen</button>
              <button type="button" class="segmented-btn ${penColor === '#1e40af' ? 'active' : ''}" data-color="#1e40af">Blue pen</button>
            </div>
            <button type="button" id="btn-clear-pad" class="btn btn-secondary btn-sm">Clear</button>
          </div>
          <p style="font-size: var(--text-sm); color: var(--text-muted); margin-top: var(--space-2);">Draw inside the box with your mouse or finger. Your signature is used automatically when you lift the pen.</p>
        </div>

        <p id="sig-status" style="font-size: var(--text-sm); margin-top: var(--space-3); color: var(--text-muted);">No signature added yet.</p>

        ${stepHeading(3, 'Place your signature')}
        <div class="controls-grid">
          <div class="form-group">
            <label class="form-label" for="select-page"><span>Page</span></label>
            <select id="select-page" class="input-select" disabled>
              <option value="1">Upload a PDF first</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label"><span>Position</span></label>
            <div class="segmented-control" id="position-control">
              <button type="button" class="segmented-btn ${position === 'bottom-right' ? 'active' : ''}" data-position="bottom-right">Bottom Right</button>
              <button type="button" class="segmented-btn ${position === 'bottom-left' ? 'active' : ''}" data-position="bottom-left">Bottom Left</button>
              <button type="button" class="segmented-btn ${position === 'center' ? 'active' : ''}" data-position="center">Center</button>
            </div>
          </div>
          <div class="form-group">
            <label class="form-label" for="slider-size">
              <span>Signature Size</span>
              <span class="form-hint" id="label-size">${sizePct}% of page width</span>
            </label>
            <div class="slider-group">
              <span style="font-size: var(--text-sm); color: var(--text-muted);">Small</span>
              <input type="range" id="slider-size" class="slider-input" min="10" max="50" value="${sizePct}" step="1" />
              <span style="font-size: var(--text-sm); color: var(--text-muted);">Large</span>
            </div>
          </div>
        </div>

        <div id="preview-wrap" style="position: relative; max-width: 760px; margin: var(--space-5) auto; border: 1px solid var(--border); border-radius: var(--radius-md, 8px); background: #ffffff; overflow: hidden; min-height: 180px;">
          <canvas id="preview-canvas" style="width: 100%; height: auto; display: block;"></canvas>
          <img id="sig-overlay" alt="Signature preview" style="position: absolute; display: none; pointer-events: none;" />
          <p id="preview-placeholder" style="text-align: center; color: #6b7280; font-size: var(--text-sm); padding: var(--space-6) var(--space-4); margin: 0;">Upload a PDF above to preview the page here.</p>
        </div>

        <div class="result-card" style="margin-bottom: var(--space-6);">
          <button id="btn-download" class="btn btn-primary btn-lg" style="width: 100%; max-width: 320px;">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
              <polyline points="7 10 12 15 17 10"></polyline>
              <line x1="12" y1="15" x2="12" y2="3"></line>
            </svg>
            Download Signed PDF
          </button>
          <p style="font-size: var(--text-sm); color: var(--text-muted); margin-top: var(--space-3);">Note: this adds a signature image to the page. It is not a cryptographic (certificate-based) digital signature.</p>
        </div>
      </div>

      <div class="tool-guide-section">
        <h2 class="tool-guide-title">Signing PDFs — common questions</h2>
        <div class="guide-faq-grid">
          <div class="faq-item">
            <div class="faq-q">How do I sign a PDF for free?</div>
            <div class="faq-a">Upload the PDF, upload a photo of your signature or draw it in the box, choose the page and position, then download the signed PDF. No sign-up and no watermark.</div>
          </div>
          <div class="faq-item">
            <div class="faq-q">Will my uploaded signature show a white box?</div>
            <div class="faq-a">No. The white paper background is removed automatically when you upload a signature photo or scan, so only the ink is placed on the page.</div>
          </div>
          <div class="faq-item">
            <div class="faq-q">Is this a legal digital signature?</div>
            <div class="faq-a">This tool places a signature image, like signing a printout and scanning it. It is not a certificate-based digital signature (DSC) and does not lock the document against changes.</div>
          </div>
          <div class="faq-item">
            <div class="faq-q">Is my document uploaded to a server?</div>
            <div class="faq-a">No. The PDF and your signature are processed entirely in your browser and never leave your device.</div>
          </div>
        </div>
      </div>
    `;

    bindEvents();
    mountDropzone();
    updateSignatureUi();
  }

  function mountDropzone() {
    createDropzone({
      containerEl: containerEl.querySelector('#pdf-dropzone-area'),
      accept: 'application/pdf',
      maxSizeBytes: 120 * 1024 * 1024,
      title: 'Drop your PDF document here',
      subtitle: 'The document you want to sign',
      formatPills: ['Sign Any Page', 'Draw or Upload', 'Zero Uploads'],
      onFilesSelected: (file) => handlePdfSelected(Array.isArray(file) ? file[0] : file)
    });
  }

  function bindEvents() {
    // Signature mode segmented control
    containerEl.querySelectorAll('#sig-mode-control .segmented-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        sigMode = btn.dataset.mode;
        containerEl.querySelectorAll('#sig-mode-control .segmented-btn')
          .forEach(b => b.classList.toggle('active', b === btn));
        containerEl.querySelector('#sig-upload-panel').style.display = sigMode === 'upload' ? '' : 'none';
        containerEl.querySelector('#sig-draw-panel').style.display = sigMode === 'draw' ? '' : 'none';
      });
    });

    containerEl.querySelector('#input-sig-file').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) handleSignatureFile(file);
      e.target.value = '';
    });

    // Pen colour
    containerEl.querySelectorAll('#pen-color-control .segmented-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        penColor = btn.dataset.color;
        containerEl.querySelectorAll('#pen-color-control .segmented-btn')
          .forEach(b => b.classList.toggle('active', b === btn));
      });
    });

    containerEl.querySelector('#btn-clear-pad').addEventListener('click', () => {
      const pad = containerEl.querySelector('#sig-pad');
      pad.getContext('2d').clearRect(0, 0, pad.width, pad.height);
      if (signature && signature.source === 'draw') {
        signature = null;
        updateSignatureUi();
      }
    });

    initSignaturePad();

    containerEl.querySelector('#select-page').addEventListener('change', (e) => {
      selectedPage = parseInt(e.target.value, 10) || 1;
      renderPreview();
    });

    containerEl.querySelectorAll('#position-control .segmented-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        position = btn.dataset.position;
        containerEl.querySelectorAll('#position-control .segmented-btn')
          .forEach(b => b.classList.toggle('active', b === btn));
        updateOverlay();
      });
    });

    const slider = containerEl.querySelector('#slider-size');
    slider.addEventListener('input', () => {
      sizePct = parseInt(slider.value, 10);
      containerEl.querySelector('#label-size').textContent = `${sizePct}% of page width`;
      updateOverlay();
    });

    containerEl.querySelector('#btn-download').addEventListener('click', downloadSignedPdf);
  }

  async function handlePdfSelected(file) {
    if (!file || (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf'))) {
      Toast.error('Please upload a valid PDF document.');
      return;
    }
    Toast.info('Reading PDF document...');

    try {
      await loadPdfJs();
      const buffer = await file.arrayBuffer();
      pdfBytes = new Uint8Array(buffer);
      // pdf.js may detach the buffer it is given, so hand it a copy.
      pdfDoc = await window.pdfjsLib.getDocument({ data: pdfBytes.slice() }).promise;
      pdfFile = file;
      pageCount = pdfDoc.numPages;
      selectedPage = pageCount; // signatures usually go on the last page
      renderFileInfo();
      renderPageOptions();
      await renderPreview();
      Toast.success('PDF loaded. Now add your signature.');
    } catch (err) {
      console.error(err);
      pdfFile = null;
      pdfBytes = null;
      pdfDoc = null;
      Toast.error('Could not open this PDF. The file may be password-protected or corrupted.');
    }
  }

  function renderFileInfo() {
    const info = containerEl.querySelector('#pdf-file-info');
    containerEl.querySelector('#pdf-dropzone-area').innerHTML = '';
    info.innerHTML = `
      <div class="file-info-strip">
        <div class="file-meta">
          <div class="file-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
              <polyline points="14 2 14 8 20 8"></polyline>
              <line x1="16" y1="13" x2="8" y2="13"></line>
              <line x1="16" y1="17" x2="8" y2="17"></line>
            </svg>
          </div>
          <div class="file-details">
            <div class="file-name" title="${escapeHtml(pdfFile.name)}">${escapeHtml(pdfFile.name)}</div>
            <div class="file-stats">${formatBytes(pdfFile.size)} • ${pageCount} ${pageCount === 1 ? 'page' : 'pages'}</div>
          </div>
        </div>
        <button id="btn-change-pdf" class="btn btn-secondary btn-sm">Choose another PDF</button>
      </div>
    `;
    info.querySelector('#btn-change-pdf').addEventListener('click', () => {
      pdfFile = null;
      pdfBytes = null;
      pdfDoc = null;
      pageCount = 0;
      pageWidthPt = 0;
      pageHeightPt = 0;
      info.innerHTML = '';
      mountDropzone();
      renderPageOptions();
      const canvas = containerEl.querySelector('#preview-canvas');
      canvas.width = 0;
      canvas.height = 0;
      containerEl.querySelector('#preview-placeholder').style.display = '';
      updateOverlay();
    });
  }

  function renderPageOptions() {
    const select = containerEl.querySelector('#select-page');
    if (!pageCount) {
      select.innerHTML = '<option value="1">Upload a PDF first</option>';
      select.disabled = true;
      return;
    }
    let options = '';
    for (let i = 1; i <= pageCount; i++) {
      options += `<option value="${i}" ${i === selectedPage ? 'selected' : ''}>Page ${i}${i === pageCount ? ' (last page)' : ''}</option>`;
    }
    select.innerHTML = options;
    select.disabled = false;
  }

  // Make near-white paper pixels transparent so an uploaded signature
  // photo/scan blends into the PDF page without a white box. Dark ink
  // pixels stay fully opaque; light grey edge pixels fade smoothly.
  function removeWhiteBackground(img) {
    const maxW = 1600;
    const scale = Math.min(1, maxW / Math.max(1, img.naturalWidth));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    try {
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] === 0) continue;
        const minChannel = Math.min(data[i], data[i + 1], data[i + 2]);
        if (minChannel >= 242) {
          data[i + 3] = 0;
        } else if (minChannel > 195) {
          // Smooth fade for anti-aliased ink edges / paper shadows.
          data[i + 3] = Math.round(data[i + 3] * (242 - minChannel) / 47);
        }
      }
      ctx.putImageData(imageData, 0, 0);
    } catch (err) {
      console.error(err);
    }
    return canvas.toDataURL('image/png');
  }

  function handleSignatureFile(file) {
    if (file.size > 25 * 1024 * 1024) {
      Toast.error(`"${file.name}" is too large (${formatBytes(file.size)}). Maximum allowed size is 25 MB. Please choose a smaller file.`);
      return;
    }
    if (!/image\/(png|jpeg)/.test(file.type) && !/\.(png|jpe?g)$/i.test(file.name)) {
      Toast.error('Please choose a PNG or JPG signature image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        signature = {
          dataUrl: removeWhiteBackground(img),
          aspect: img.naturalWidth / Math.max(1, img.naturalHeight),
          source: 'upload'
        };
        containerEl.querySelector('#sig-upload-name').textContent = file.name;
        containerEl.querySelector('#sig-upload-preview').innerHTML =
          `<img src="${signature.dataUrl}" alt="Your signature" style="max-width: 260px; max-height: 110px; border: 1px solid var(--border); border-radius: var(--radius-md, 8px); background: #fff; padding: 6px;" />`;
        updateSignatureUi();
        Toast.success('Signature added — white background removed automatically.');
      };
      img.onerror = () => Toast.error('Failed to read the signature image.');
      img.src = e.target.result;
    };
    reader.onerror = () => Toast.error('Failed to read the signature image.');
    reader.readAsDataURL(file);
  }

  function initSignaturePad() {
    const pad = containerEl.querySelector('#sig-pad');
    const ctx = pad.getContext('2d');
    let drawing = false;
    let lastX = 0;
    let lastY = 0;

    function padPoint(e) {
      const rect = pad.getBoundingClientRect();
      return {
        x: (e.clientX - rect.left) * (pad.width / rect.width),
        y: (e.clientY - rect.top) * (pad.height / rect.height)
      };
    }

    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      pad.setPointerCapture(e.pointerId);
      drawing = true;
      const p = padPoint(e);
      lastX = p.x;
      lastY = p.y;
      // A dot, so a single tap still leaves a mark.
      ctx.fillStyle = penColor;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    });

    pad.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      e.preventDefault();
      const p = padPoint(e);
      ctx.strokeStyle = penColor;
      ctx.lineWidth = 4.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(lastX, lastY);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      lastX = p.x;
      lastY = p.y;
    });

    function finishStroke() {
      if (!drawing) return;
      drawing = false;
      captureDrawnSignature();
    }
    pad.addEventListener('pointerup', finishStroke);
    pad.addEventListener('pointercancel', finishStroke);
  }

  // Export the pad as a transparent PNG, trimmed to the ink so placement
  // and aspect ratio match what the user actually drew.
  function captureDrawnSignature() {
    const pad = containerEl.querySelector('#sig-pad');
    const ctx = pad.getContext('2d');
    const { width, height } = pad;
    const data = ctx.getImageData(0, 0, width, height).data;
    let minX = width, minY = height, maxX = -1, maxY = -1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3] > 10) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return; // nothing drawn
    const padPx = 10;
    minX = Math.max(0, minX - padPx);
    minY = Math.max(0, minY - padPx);
    maxX = Math.min(width - 1, maxX + padPx);
    maxY = Math.min(height - 1, maxY + padPx);
    const cropW = maxX - minX + 1;
    const cropH = maxY - minY + 1;
    const crop = document.createElement('canvas');
    crop.width = cropW;
    crop.height = cropH;
    crop.getContext('2d').drawImage(pad, minX, minY, cropW, cropH, 0, 0, cropW, cropH);
    signature = {
      dataUrl: crop.toDataURL('image/png'),
      aspect: cropW / cropH,
      source: 'draw'
    };
    updateSignatureUi();
  }

  function updateSignatureUi() {
    const status = containerEl.querySelector('#sig-status');
    if (status) {
      status.textContent = signature
        ? `Signature ready (${signature.source === 'draw' ? 'drawn' : 'uploaded image'}). Choose its page, position and size below.`
        : 'No signature added yet.';
    }
    updateOverlay();
  }

  // Signature rectangle in PDF points (origin bottom-left), shared by the
  // preview overlay and the final PDF so both match.
  function signatureRectPt(pageW, pageH) {
    const w = pageW * (sizePct / 100);
    const h = w / Math.max(0.1, signature ? signature.aspect : 3);
    let x, y;
    if (position === 'bottom-left') {
      x = MARGIN_PT;
      y = MARGIN_PT;
    } else if (position === 'center') {
      x = (pageW - w) / 2;
      y = (pageH - h) / 2;
    } else {
      x = pageW - MARGIN_PT - w;
      y = MARGIN_PT;
    }
    return { x, y, width: w, height: h };
  }

  function updateOverlay() {
    const overlay = containerEl.querySelector('#sig-overlay');
    if (!overlay) return;
    if (!signature || !pageWidthPt || !pageHeightPt) {
      overlay.style.display = 'none';
      return;
    }
    const rect = signatureRectPt(pageWidthPt, pageHeightPt);
    // Percentage positioning keeps the overlay glued to the page at any
    // container width, including after a resize/rotation.
    overlay.src = signature.dataUrl;
    overlay.style.display = 'block';
    overlay.style.width = `${sizePct}%`;
    overlay.style.left = `${(rect.x / pageWidthPt) * 100}%`;
    overlay.style.bottom = `${(rect.y / pageHeightPt) * 100}%`;
  }

  async function renderPreview() {
    if (!pdfDoc) return;
    const token = ++renderToken;
    try {
      const page = await pdfDoc.getPage(selectedPage);
      if (token !== renderToken) return;
      const unit = page.getViewport({ scale: 1 });
      pageWidthPt = unit.width;
      pageHeightPt = unit.height;

      const wrap = containerEl.querySelector('#preview-wrap');
      const canvas = containerEl.querySelector('#preview-canvas');
      const cssWidth = Math.min(wrap.clientWidth || 700, 760);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const scale = (cssWidth / unit.width) * dpr;
      const viewport = page.getViewport({ scale });
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;
      if (token !== renderToken) return;
      containerEl.querySelector('#preview-placeholder').style.display = 'none';
      updateOverlay();
    } catch (err) {
      console.error(err);
      Toast.error('Could not preview this page.');
    }
  }

  // Always embed as PNG (keeps transparency for drawn/transparent signatures).
  async function signaturePngBytes() {
    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = signature.dataUrl;
    });
    const maxW = 1200;
    const scale = Math.min(1, maxW / Math.max(1, img.naturalWidth));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(res => canvas.toBlob(res, 'image/png'));
    return new Uint8Array(await blob.arrayBuffer());
  }

  async function downloadSignedPdf() {
    if (!pdfBytes || !pdfDoc) {
      Toast.error('Please upload a PDF first (Step 1).');
      return;
    }
    if (!signature) {
      Toast.error('Please add your signature first (Step 2) — upload an image or draw one.');
      return;
    }
    const btn = containerEl.querySelector('#btn-download');
    btn.disabled = true;
    try {
      const { PDFDocument } = await loadPdfLib();
      const doc = await PDFDocument.load(pdfBytes.slice());
      const pngBytes = await signaturePngBytes();
      const embedded = await doc.embedPng(pngBytes);
      const pages = doc.getPages();
      const page = pages[Math.min(selectedPage, pages.length) - 1];
      const { width, height } = page.getSize();
      const rect = signatureRectPt(width, height);
      page.drawImage(embedded, rect);

      const outBytes = await doc.save();
      const blob = new Blob([outBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'docvero-signed.pdf';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      trackToolDownload('sign-pdf');
      Toast.success('Signed PDF downloaded.');
    } catch (err) {
      console.error(err);
      Toast.error('Could not sign this PDF. The file may be password-protected or corrupted.');
    } finally {
      btn.disabled = false;
    }
  }
}
