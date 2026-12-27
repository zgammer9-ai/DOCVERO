/**
 * DOCVERO Photo Name & Date
 * Add the classic white name-and-date strip below a passport/form photo,
 * as asked for on many Indian exam and job application forms.
 * 100% client-side; the photo never leaves the device.
 */

import { formatBytes, createDropzone } from '../ui/dropzone.js';
import { Toast } from '../ui/toast.js';
import { trackToolDownload } from '../ui/analytics.js';

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function initPhotoNameDate(containerEl) {
  let originalFile = null;
  let originalImg = null;
  let nameValue = '';
  let dateValue = todayInputValue(); // yyyy-mm-dd for the date input; '' = no date line
  let fontPercent = 5.5; // font size as % of photo width, so it scales with the photo
  let targetKb = 0; // 0 = original quality, 50 = strict cap
  let currentBlob = null;
  let processTimer = null;
  let processToken = 0;

  renderInitialView();

  function todayInputValue() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
  }

  // yyyy-mm-dd (date input) -> DD-MM-YYYY (printed on the photo)
  function displayDate() {
    if (!dateValue) return '';
    const parts = dateValue.split('-');
    if (parts.length !== 3) return '';
    return parts[2] + '-' + parts[1] + '-' + parts[0];
  }

  function headerHtml() {
    return `
      <div class="tool-header-section">
        <div class="breadcrumbs">
          <a href="/">Home</a>
          <span class="separator">/</span>
          <a href="/form-tools">For Forms</a>
          <span class="separator">/</span>
          <span>Photo Name &amp; Date</span>
        </div>
        <h1 class="tool-main-heading">
          Photo with Name &amp; Date
          <span class="badge badge-local">Processed locally in browser</span>
        </h1>
        <p class="tool-subheading">Add your name and the photo date on a white strip below your passport photo, in the classic style asked for on many Indian exam and job application forms — free, with no sign-up.</p>
      </div>
    `;
  }

  function renderInitialView() {
    containerEl.innerHTML = `
      ${headerHtml()}

      <div id="dropzone-area"></div>

      <div class="tool-guide-section">
        <h2 class="tool-guide-title">Common questions</h2>
        <div class="guide-faq-grid">
          <div class="faq-item">
            <div class="faq-q">Why do forms ask for name and date on the photo?</div>
            <div class="faq-a">Many exam and application forms ask for a recent photo with your name and the date the photo was taken printed below it, so the photo can be matched to you and checked for recency.</div>
          </div>
          <div class="faq-item">
            <div class="faq-q">Which date should I write?</div>
            <div class="faq-a">Use the date the photo was taken, or today's date if the form asks for a recent photo. It is printed as DD-MM-YYYY. If your form asks for name only, clear the date and only the name line will be added.</div>
          </div>
          <div class="faq-item">
            <div class="faq-q">My form has a size limit. What should I choose?</div>
            <div class="faq-a">Choose Under 50 KB if your form limits the photo size; the download will be kept below 50 KB. Otherwise, Original quality gives the clearest result.</div>
          </div>
          <div class="faq-item">
            <div class="faq-q">Is my photo uploaded to a server?</div>
            <div class="faq-a">No. Everything runs in your browser, and your photo never leaves your device.</div>
          </div>
        </div>
      </div>
    `;

    createDropzone({
      containerEl: containerEl.querySelector('#dropzone-area'),
      accept: 'image/*',
      maxSizeBytes: 25 * 1024 * 1024,
      title: 'Drop your photo here',
      subtitle: 'Passport or form photo',
      formatPills: ['Name & Date Strip', 'Under 50 KB Option', 'Zero Uploads'],
      onFilesSelected: (file) => handleFileSelected(Array.isArray(file) ? file[0] : file)
    });
  }

  function handleFileSelected(file) {
    if (!file || !file.type.startsWith('image/')) {
      Toast.error('Please upload a valid image file.');
      return;
    }
    originalFile = file;
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        originalImg = img;
        renderWorkspace();
      };
      img.onerror = () => Toast.error('Failed to read image.');
      img.src = e.target.result;
    };
    reader.onerror = () => Toast.error('Failed to read image.');
    reader.readAsDataURL(file);
  }

  // Cap the photo at ~1600px on its longest side, preserving aspect ratio.
  function photoDimensions() {
    const maxDim = 1600;
    let w = originalImg.naturalWidth;
    let h = originalImg.naturalHeight;
    if (Math.max(w, h) > maxDim) {
      const scale = maxDim / Math.max(w, h);
      w = Math.round(w * scale);
      h = Math.round(h * scale);
    }
    return { w, h };
  }

  function baseFontPx(photoWidth) {
    return Math.max(12, Math.round(photoWidth * fontPercent / 100));
  }

  // Strip height grows with the font size and the number of lines.
  function stripHeight(photoWidth) {
    const fontPx = baseFontPx(photoWidth);
    const lines = displayDate() ? 2 : 1;
    const padding = Math.round(fontPx * 0.55);
    const lineHeight = Math.round(fontPx * 1.35);
    return padding * 2 + lineHeight * lines;
  }

  function renderWorkspace() {
    const safeName = escapeHtml(originalFile.name);
    containerEl.innerHTML = `
      ${headerHtml()}

      <div class="file-info-strip">
        <div class="file-meta">
          <div class="file-details">
            <div class="file-name" title="${safeName}">${safeName}</div>
            <div class="file-stats">Original: ${originalImg.naturalWidth} × ${originalImg.naturalHeight} px • ${formatBytes(originalFile.size)}</div>
          </div>
        </div>
        <button id="btn-change-file" class="btn btn-secondary btn-sm">Upload different photo</button>
      </div>

      <div class="tool-workspace">
        <div class="controls-grid">
          <div class="form-group">
            <label class="form-label" for="input-name">
              <span>Your Name</span>
              <span class="form-hint">As on your application form</span>
            </label>
            <input type="text" id="input-name" class="input-text" maxlength="60"
              placeholder="Enter your full name" autocomplete="name" />
          </div>

          <div class="form-group">
            <label class="form-label" for="input-date">
              <span>Date of Photo</span>
              <span class="form-hint" id="label-date-display"></span>
            </label>
            <div style="display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap;">
              <input type="date" id="input-date" class="input-text" style="flex: 1; min-width: 160px;" />
              <button type="button" id="btn-clear-date" class="btn btn-secondary btn-sm">No date</button>
            </div>
            <p style="font-size: var(--text-sm); color: var(--text-muted); margin-top: 6px;">Printed below your name as DD-MM-YYYY. Tap No date if your form asks for name only.</p>
          </div>

          <div class="form-group">
            <label class="form-label" for="slider-font">
              <span>Text Size</span>
              <span class="form-hint" id="label-font"></span>
            </label>
            <div class="slider-group">
              <span style="font-size: var(--text-sm); color: var(--text-muted);">Small</span>
              <input type="range" id="slider-font" class="slider-input" min="3" max="10" step="0.25" />
              <span style="font-size: var(--text-sm); color: var(--text-muted);">Large</span>
            </div>
            <p style="font-size: var(--text-sm); color: var(--text-muted); margin-top: 6px;">A long name is automatically fitted to the photo width.</p>
          </div>

          <div class="form-group">
            <label class="form-label">
              <span>Download Size</span>
              <span class="form-hint" id="badge-size">${targetKb ? 'Under ' + targetKb + ' KB' : 'Original quality'}</span>
            </label>
            <div class="segmented-control" id="size-selector">
              <button type="button" class="segmented-btn ${targetKb === 0 ? 'active' : ''}" data-kb="0">Original quality</button>
              <button type="button" class="segmented-btn ${targetKb === 50 ? 'active' : ''}" data-kb="50">Under 50 KB</button>
            </div>
          </div>
        </div>

        <div style="max-width: 420px; margin: 0 auto var(--space-5);">
          <div style="font-size: var(--text-sm); font-weight: 600; margin-bottom: 6px;">Preview</div>
          <canvas id="canvas-preview" style="width: 100%; height: auto; display: block; border: 1px solid var(--border); border-radius: var(--radius-md, 8px); background: #fff;"></canvas>
        </div>

        <div class="result-card" style="margin-bottom: var(--space-6);">
          <div class="result-comparison">
            <div class="result-stat-box">
              <span class="stat-label">Output Dimensions</span>
              <span class="stat-value" id="res-dimensions" style="font-size: var(--text-base);">—</span>
            </div>
            <div style="color: var(--border-strong);">•</div>
            <div class="result-stat-box">
              <span class="stat-label">Output Size</span>
              <span class="stat-value" id="res-filesize">Calculating...</span>
            </div>
          </div>
          <button id="btn-download" class="btn btn-primary btn-lg" style="width: 100%; max-width: 320px;" disabled>
            Download Photo (JPG)
          </button>
        </div>
      </div>
    `;

    // Set values via DOM properties (never interpolated into HTML).
    const inputName = containerEl.querySelector('#input-name');
    const inputDate = containerEl.querySelector('#input-date');
    const sliderFont = containerEl.querySelector('#slider-font');
    inputName.value = nameValue;
    inputDate.value = dateValue;
    sliderFont.value = String(fontPercent);

    containerEl.querySelector('#btn-change-file').addEventListener('click', () => renderInitialView());

    inputName.addEventListener('input', () => {
      nameValue = inputName.value;
      scheduleProcess();
    });

    inputDate.addEventListener('input', () => {
      dateValue = inputDate.value;
      scheduleProcess();
    });
    inputDate.addEventListener('change', () => {
      dateValue = inputDate.value;
      scheduleProcess();
    });

    containerEl.querySelector('#btn-clear-date').addEventListener('click', () => {
      dateValue = '';
      inputDate.value = '';
      scheduleProcess();
    });

    sliderFont.addEventListener('input', () => {
      fontPercent = parseFloat(sliderFont.value);
      scheduleProcess();
    });

    containerEl.querySelectorAll('#size-selector .segmented-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        targetKb = parseInt(btn.dataset.kb, 10);
        containerEl.querySelectorAll('#size-selector .segmented-btn')
          .forEach(b => b.classList.toggle('active', b === btn));
        containerEl.querySelector('#badge-size').textContent =
          targetKb ? 'Under ' + targetKb + ' KB' : 'Original quality';
        scheduleProcess();
      });
    });

    containerEl.querySelector('#btn-download').addEventListener('click', downloadPhoto);

    processImage();
  }

  function scheduleProcess() {
    // Redraw the preview immediately; debounce the (heavier) size calculation.
    drawPreview();
    updateLabels();
    clearTimeout(processTimer);
    processTimer = setTimeout(updateOutputBlob, 150);
  }

  function updateLabels() {
    const { w } = photoDimensions();
    const labelFont = containerEl.querySelector('#label-font');
    if (labelFont) labelFont.textContent = baseFontPx(w) + ' px';
    const labelDate = containerEl.querySelector('#label-date-display');
    if (labelDate) labelDate.textContent = displayDate() ? 'Prints as ' + displayDate() : 'No date line';
  }

  function drawPreview() {
    const canvas = containerEl.querySelector('#canvas-preview');
    if (!canvas || !originalImg) return null;

    const { w, h } = photoDimensions();
    const stripH = stripHeight(w);
    canvas.width = w;
    canvas.height = h + stripH;

    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h + stripH);
    ctx.drawImage(originalImg, 0, 0, w, h);

    const fontPx = baseFontPx(w);
    const lineHeight = Math.round(fontPx * 1.35);
    const lines = [nameValue.trim() || 'YOUR NAME'];
    if (displayDate()) lines.push(displayDate());

    ctx.fillStyle = '#111111';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const maxTextWidth = w * 0.92;
    lines.forEach((line, index) => {
      // Shrink this line's font if it would overflow the photo width.
      let px = fontPx;
      ctx.font = '700 ' + px + 'px Arial, Helvetica, sans-serif';
      const measured = ctx.measureText(line).width;
      if (measured > maxTextWidth && measured > 0) {
        px = Math.max(10, Math.floor(px * maxTextWidth / measured));
        ctx.font = '700 ' + px + 'px Arial, Helvetica, sans-serif';
      }
      const y = h + stripH / 2 + (index - (lines.length - 1) / 2) * lineHeight;
      ctx.fillText(line, w / 2, y, maxTextWidth);
    });

    const resDimensions = containerEl.querySelector('#res-dimensions');
    if (resDimensions) resDimensions.textContent = w + ' × ' + (h + stripH) + ' px';

    return canvas;
  }

  async function processImage() {
    drawPreview();
    updateLabels();
    await updateOutputBlob();
  }

  async function updateOutputBlob() {
    const canvas = containerEl.querySelector('#canvas-preview');
    const resFilesize = containerEl.querySelector('#res-filesize');
    const btnDownload = containerEl.querySelector('#btn-download');
    if (!canvas || !resFilesize || !btnDownload) return;

    const token = ++processToken;
    resFilesize.textContent = 'Calculating...';
    btnDownload.disabled = true;

    const blob = targetKb
      ? await generateStrictBlob(canvas, targetKb * 1024)
      : await new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.92));

    if (token !== processToken) return; // a newer edit superseded this result
    currentBlob = blob;
    if (!blob) {
      resFilesize.textContent = 'Could not generate photo';
      return;
    }
    resFilesize.textContent = targetKb
      ? formatBytes(blob.size) + ' (Target: <' + targetKb + ' KB)'
      : formatBytes(blob.size);
    btnDownload.disabled = false;
  }

  async function downloadPhoto() {
    if (!nameValue.trim()) {
      Toast.error('Please enter your name before downloading.');
      const inputName = containerEl.querySelector('#input-name');
      if (inputName) inputName.focus();
      return;
    }
    if (!currentBlob) {
      await updateOutputBlob();
      if (!currentBlob) {
        Toast.error('Could not generate the photo. Please try again.');
        return;
      }
    }
    const url = URL.createObjectURL(currentBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'docvero-photo-name-date.jpg';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    trackToolDownload('photo-name-date');
    Toast.success('Photo with name & date downloaded!');
  }

  async function generateStrictBlob(canvas, maxBytes) {
    let minQ = 0.1;
    let maxQ = 0.95;
    let bestBlob = null;
    for (let i = 0; i < 7; i++) {
      const q = (minQ + maxQ) / 2;
      const blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', q));
      if (!blob) break;
      if (blob.size <= maxBytes) {
        bestBlob = blob;
        minQ = q;
      } else {
        maxQ = q;
      }
    }
    if (!bestBlob) bestBlob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.1));
    return bestBlob;
  }
}
