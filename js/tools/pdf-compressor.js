/**
 * DOCVERO PDF Compressor
 * Shrinks a PDF to a target size (e.g. under 100 KB / 200 KB for exam portals)
 * by re-rendering each page with PDF.js and rebuilding with pdf-lib.
 * Best for scanned documents and certificates. 100% client-side.
 */

import { formatBytes, createDropzone } from '../ui/dropzone.js';
import { Toast } from '../ui/toast.js';

export function initPdfCompressor(containerEl) {
  let currentFile = null;
  let pdfDoc = null;
  let targetKb = 200;
  let resultBlob = null;

  renderInitialView();

  function headerHtml() {
    return `
      <div class="tool-header-section">
        <div class="breadcrumbs">
          <a href="/">Home</a>
          <span class="separator">/</span>
          <a href="/pdf-tools">PDF Tools</a>
          <span class="separator">/</span>
          <span>PDF Compressor</span>
        </div>
        <h1 class="tool-main-heading">
          PDF Compressor
          <span class="badge badge-local">Processed locally in browser</span>
        </h1>
        <p class="tool-subheading">Reduce PDF size to under 100 KB, 200 KB or 500 KB for SSC, UPSC and other exam portals. Pages are re-rendered as images, so this works best for scanned documents and certificates.</p>
      </div>
    `;
  }

  function renderInitialView() {
    containerEl.innerHTML = `
      ${headerHtml()}

      <div id="dropzone-area"></div>

      <div class="tool-guide-section">
        <h2 class="tool-guide-title">Guidelines for Exam & Job Portals</h2>
        <div class="guide-faq-grid">
          <div class="faq-item">
            <div class="faq-q">What size limit do portals usually set for PDFs?</div>
            <div class="faq-a">Many government and university portals (SSC, UPSC, State PSC) cap document uploads at 100 KB, 200 KB or 500 KB. Pick the preset just below your portal limit, or enter a custom size.</div>
          </div>
          <div class="faq-item">
            <div class="faq-q">Will my document stay private?</div>
            <div class="faq-a">Yes! Pages are re-rendered as images directly on your device. Your PDF is never uploaded to any server, so certificates and ID proofs stay with you.</div>
          </div>
          <div class="faq-item">
            <div class="faq-q">Is this good for every PDF?</div>
            <div class="faq-a">It works best for scanned documents, marksheets and certificates. Because pages become images, selectable text and links are removed, so keep your original if you need searchable text.</div>
          </div>
        </div>
      </div>
    `;

    createDropzone({
      containerEl: containerEl.querySelector('#dropzone-area'),
      accept: 'application/pdf',
      title: 'Drop your PDF document here',
      subtitle: 'Compress to under 100 KB, 200 KB or 500 KB for form uploads',
      formatPills: ['Under 100 KB', 'Under 200 KB', 'Under 500 KB', 'Zero Uploads'],
      onFilesSelected: (file) => handlePdfSelected(file)
    });
  }

  async function handlePdfSelected(file) {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      Toast.error('Please upload a valid PDF document.');
      return;
    }
    if (typeof window.pdfjsLib === 'undefined' || typeof window.PDFLib === 'undefined') {
      Toast.error('PDF engine is loading. Please wait a moment and try again.');
      return;
    }

    currentFile = file;
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = '/js/vendor/pdf.worker.min.js';
    Toast.info('Reading PDF document...');

    try {
      const arrayBuffer = await file.arrayBuffer();
      pdfDoc = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      resultBlob = null;
      renderWorkspace();
    } catch (err) {
      console.error(err);
      Toast.error('Could not open this PDF. The file may be password-protected or corrupted.');
    }
  }

  function renderWorkspace() {
    containerEl.innerHTML = `
      ${headerHtml()}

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
            <div class="file-name" title="${currentFile.name}">${currentFile.name}</div>
            <div class="file-stats">Original: ${formatBytes(currentFile.size)} • ${pdfDoc.numPages} ${pdfDoc.numPages === 1 ? 'page' : 'pages'}</div>
          </div>
        </div>
        <button id="btn-change-file" class="btn btn-secondary btn-sm">Choose another PDF</button>
      </div>

      <div class="tool-workspace">
        <div class="form-group" style="margin-bottom: var(--space-5);">
          <label class="form-label">
            <span>Target File Size Limit</span>
            <span class="form-hint" id="badge-kb-limit">Under ${targetKb} KB</span>
          </label>
          <div style="display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: center;">
            <button type="button" class="btn btn-secondary btn-sm kb-btn ${targetKb === 100 ? 'btn-primary' : ''}" data-kb="100">Under 100 KB</button>
            <button type="button" class="btn btn-secondary btn-sm kb-btn ${targetKb === 200 ? 'btn-primary' : ''}" data-kb="200">Under 200 KB</button>
            <button type="button" class="btn btn-secondary btn-sm kb-btn ${targetKb === 500 ? 'btn-primary' : ''}" data-kb="500">Under 500 KB</button>
            <input type="number" id="input-custom-kb" class="input-text" style="max-width: 110px;" placeholder="Custom KB" min="20" max="10000" />
          </div>
          <p style="font-size: var(--text-sm); color: var(--text-muted); margin-top: var(--space-2);">Note: pages are re-rendered as images to shrink the file — best for scanned documents and certificates. Selectable text will be removed.</p>
        </div>

        <div style="display: flex; flex-wrap: wrap; gap: var(--space-3); align-items: center; margin-bottom: var(--space-6);">
          <button id="btn-compress" class="btn btn-primary btn-lg">Compress PDF</button>
          <span id="compress-progress" style="font-size: var(--text-sm); color: var(--text-muted);"></span>
        </div>

        <div class="result-card" id="result-card" style="display: none; margin-bottom: var(--space-6);">
          <div class="result-comparison">
            <div class="result-stat-box">
              <span class="stat-label">Original Size</span>
              <span class="stat-value" id="res-original" style="font-size: var(--text-base);">${formatBytes(currentFile.size)}</span>
            </div>
            <div style="color: var(--border-strong);">→</div>
            <div class="result-stat-box">
              <span class="stat-label">Compressed Size</span>
              <span class="stat-value" id="res-compressed">—</span>
            </div>
            <div style="color: var(--border-strong);">•</div>
            <div class="result-stat-box">
              <span class="stat-label">Reduced</span>
              <span class="stat-value" id="res-reduced" style="font-size: var(--text-base);">—</span>
            </div>
          </div>
          <p id="res-target-note" style="font-size: var(--text-sm); margin: var(--space-3) 0;"></p>
          <button id="btn-download" class="btn btn-primary btn-lg" style="width: 100%; max-width: 300px;" disabled>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
              <polyline points="7 10 12 15 17 10"></polyline>
              <line x1="12" y1="15" x2="12" y2="3"></line>
            </svg>
            Download Compressed PDF
          </button>
        </div>
      </div>
    `;

    containerEl.querySelector('#btn-change-file').addEventListener('click', () => renderInitialView());

    const kbBtns = containerEl.querySelectorAll('.kb-btn');
    const inputCustomKb = containerEl.querySelector('#input-custom-kb');
    const badgeKbLimit = containerEl.querySelector('#badge-kb-limit');

    kbBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        kbBtns.forEach(b => b.classList.remove('btn-primary'));
        btn.classList.add('btn-primary');
        targetKb = parseInt(btn.dataset.kb, 10);
        badgeKbLimit.textContent = `Under ${targetKb} KB`;
        inputCustomKb.value = '';
      });
    });

    inputCustomKb.addEventListener('input', () => {
      const val = parseInt(inputCustomKb.value, 10);
      if (val && val > 0) {
        kbBtns.forEach(b => b.classList.remove('btn-primary'));
        targetKb = val;
        badgeKbLimit.textContent = `Under ${targetKb} KB`;
      }
    });

    const btnCompress = containerEl.querySelector('#btn-compress');
    const progressText = containerEl.querySelector('#compress-progress');
    const btnDownload = containerEl.querySelector('#btn-download');

    btnCompress.addEventListener('click', async () => {
      btnCompress.disabled = true;
      btnDownload.disabled = true;
      try {
        resultBlob = await compressPdf(targetKb * 1024, (msg) => { progressText.textContent = msg; });
        showResult();
        progressText.textContent = 'Done!';
        Toast.success('PDF compressed successfully.');
      } catch (err) {
        console.error(err);
        progressText.textContent = '';
        Toast.error('Compression failed. This PDF may be password-protected or corrupted.');
      } finally {
        btnCompress.disabled = false;
        btnCompress.textContent = 'Compress Again';
      }
    });

    btnDownload.addEventListener('click', () => {
      if (!resultBlob) return;
      const url = URL.createObjectURL(resultBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'docvero-compressed.pdf';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      Toast.success('Compressed PDF downloaded. Ready for portal upload!');
    });

    function showResult() {
      const card = containerEl.querySelector('#result-card');
      card.style.display = '';
      const reducedPct = Math.max(0, Math.round((1 - resultBlob.size / currentFile.size) * 100));
      containerEl.querySelector('#res-compressed').textContent = formatBytes(resultBlob.size);
      containerEl.querySelector('#res-reduced').textContent = `-${reducedPct}%`;
      const note = containerEl.querySelector('#res-target-note');
      if (resultBlob.size <= targetKb * 1024) {
        note.textContent = `✅ Under your ${targetKb} KB target — ready for portal upload.`;
      } else {
        note.textContent = `⚠️ Smallest we could reach is ${formatBytes(resultBlob.size)}, still above the ${targetKb} KB target. Try a higher target, or split the PDF into fewer pages first.`;
      }
      btnDownload.disabled = false;
    }
  }

  // Render every page once at a base scale, then try quality/scale
  // combinations (largest first) until the rebuilt PDF fits the target.
  async function compressPdf(targetBytes, onProgress) {
    const baseScale = 1.5;
    const pages = [];

    for (let i = 1; i <= pdfDoc.numPages; i++) {
      onProgress(`Rendering page ${i} of ${pdfDoc.numPages}...`);
      const page = await pdfDoc.getPage(i);
      const viewport = page.getViewport({ scale: baseScale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;
      const unit = page.getViewport({ scale: 1 });
      pages.push({ canvas, widthPt: unit.width, heightPt: unit.height });
    }

    const attempts = [
      { scale: 1.0, quality: 0.82 },
      { scale: 1.0, quality: 0.65 },
      { scale: 0.85, quality: 0.55 },
      { scale: 0.7, quality: 0.45 },
      { scale: 0.55, quality: 0.38 },
      { scale: 0.45, quality: 0.3 },
      { scale: 0.35, quality: 0.24 },
      { scale: 0.28, quality: 0.18 }
    ];

    let bestBlob = null;
    for (const attempt of attempts) {
      onProgress('Compressing pages to fit target size...');
      const blob = await buildPdf(pages, attempt.scale, attempt.quality);
      if (!bestBlob || blob.size < bestBlob.size) bestBlob = blob;
      if (blob.size <= targetBytes) return blob;
    }
    return bestBlob;
  }

  async function buildPdf(pages, scaleFactor, quality) {
    const { PDFDocument } = window.PDFLib;
    const outDoc = await PDFDocument.create();

    for (const { canvas, widthPt, heightPt } of pages) {
      let source = canvas;
      if (scaleFactor < 1) {
        source = document.createElement('canvas');
        source.width = Math.max(1, Math.round(canvas.width * scaleFactor));
        source.height = Math.max(1, Math.round(canvas.height * scaleFactor));
        const sctx = source.getContext('2d');
        sctx.fillStyle = '#ffffff';
        sctx.fillRect(0, 0, source.width, source.height);
        sctx.imageSmoothingEnabled = true;
        sctx.imageSmoothingQuality = 'high';
        sctx.drawImage(canvas, 0, 0, source.width, source.height);
      }

      const jpgBlob = await new Promise(res => source.toBlob(res, 'image/jpeg', quality));
      const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
      const embedded = await outDoc.embedJpg(jpgBytes);
      const page = outDoc.addPage([widthPt, heightPt]);
      page.drawImage(embedded, { x: 0, y: 0, width: widthPt, height: heightPt });
    }

    const pdfBytes = await outDoc.save();
    return new Blob([pdfBytes], { type: 'application/pdf' });
  }
}
