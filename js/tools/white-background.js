/**
 * DOCVERO White Background Maker
 * Photo ka background safed karo — form photos, signature scans aur
 * documents ke liye. Light/plain background ko pure white banata hai,
 * shadows aur yellow tint hatata hai. 100% client-side.
 */

import { formatBytes, createDropzone } from '../ui/dropzone.js';
import { Toast } from '../ui/toast.js';

export function initWhiteBackground(containerEl) {
  let originalFile = null;
  let originalImg = null;
  let strength = 85; // 0 gentle .. 100 strong
  let targetKb = 0; // 0 = original quality, else strict cap
  let currentBlob = null;
  let processTimer = null;

  renderInitialView();

  function headerHtml() {
    return `
      <div class="tool-header-section">
        <div class="breadcrumbs">
          <a href="/">Home</a>
          <span class="separator">/</span>
          <a href="/image-tools">Image Tools</a>
          <span class="separator">/</span>
          <span>White Background Maker</span>
        </div>
        <h1 class="tool-main-heading">
          White Background Maker
          <span class="badge badge-local">Processed locally in browser</span>
        </h1>
        <p class="tool-subheading">Photo ka background safed karo — form photo, signature scan ya document ki peeli/shadow wali background ko pure white banao, free mein. Best for light or plain backgrounds; complex backgrounds may not fully clean.</p>
      </div>
    `;
  }

  function renderInitialView() {
    containerEl.innerHTML = `
      ${headerHtml()}

      <div id="dropzone-area"></div>

      <div class="tool-guide-section">
        <h2 class="tool-guide-title">Kab kaam aayega ye tool?</h2>
        <div class="guide-faq-grid">
          <div class="faq-item">
            <div class="faq-q">Form photo ka background white kaise kare?</div>
            <div class="faq-a">Photo upload karo, strength slider badhao jab tak background safed na ho jaye, phir download karo. Halki/plain background par sabse acha result milta hai.</div>
          </div>
          <div class="faq-item">
            <div class="faq-q">Signature scan peela pad gaya hai, saaf hoga?</div>
            <div class="faq-a">Haan. Zyada strength par kagaz pure white ho jata hai aur syahi (ink) gehri ho jati hai — phone se liye signature photo ke liye perfect.</div>
          </div>
          <div class="faq-item">
            <div class="faq-q">Kya meri photo server par upload hoti hai?</div>
            <div class="faq-a">Bilkul nahi. Sab kuch aapke browser mein hota hai, photo device se bahar nahi jati.</div>
          </div>
        </div>
      </div>
    `;

    createDropzone({
      containerEl: containerEl.querySelector('#dropzone-area'),
      accept: 'image/*',
      title: 'Drop your photo here',
      subtitle: 'Background safed karo — form photo, signature ya document',
      formatPills: ['White Background', 'Signature Saaf Karo', 'Zero Uploads'],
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
    reader.readAsDataURL(file);
  }

  function outputDimensions() {
    const maxDim = 2000;
    let w = originalImg.naturalWidth;
    let h = originalImg.naturalHeight;
    if (Math.max(w, h) > maxDim) {
      const scale = maxDim / Math.max(w, h);
      w = Math.round(w * scale);
      h = Math.round(h * scale);
    }
    return { w, h };
  }

  function renderWorkspace() {
    const { w, h } = outputDimensions();
    containerEl.innerHTML = `
      ${headerHtml()}

      <div class="file-info-strip">
        <div class="file-meta">
          <div class="file-details">
            <div class="file-name" title="${originalFile.name}">${originalFile.name}</div>
            <div class="file-stats">Original: ${originalImg.naturalWidth} × ${originalImg.naturalHeight} px • ${formatBytes(originalFile.size)}</div>
          </div>
        </div>
        <button id="btn-change-file" class="btn btn-secondary btn-sm">Upload different photo</button>
      </div>

      <div class="tool-workspace">
        <div class="controls-grid">
          <div class="form-group">
            <label class="form-label" for="slider-strength">
              <span>Background Safed Karne ki Taakat</span>
              <span class="form-hint" id="label-strength">${strengthLabel()}</span>
            </label>
            <div class="slider-group">
              <span style="font-size: var(--text-sm); color: var(--text-muted);">Halka</span>
              <input type="range" id="slider-strength" class="slider-input" min="0" max="100" value="${strength}" step="1" />
              <span style="font-size: var(--text-sm); color: var(--text-muted);">Zyada</span>
            </div>
            <p style="font-size: var(--text-sm); color: var(--text-muted); margin-top: 6px;">Signature/document ke liye zyada, chehre wali photo ke liye halka rakho.</p>
          </div>

          <div class="form-group">
            <label class="form-label">
              <span>Download Size</span>
              <span class="form-hint" id="badge-size">${targetKb ? 'Under ' + targetKb + ' KB' : 'Original quality'}</span>
            </label>
            <div style="display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap;">
              <button type="button" class="btn btn-secondary btn-sm size-btn ${targetKb === 0 ? 'btn-primary' : ''}" data-kb="0">Original</button>
              <button type="button" class="btn btn-secondary btn-sm size-btn ${targetKb === 50 ? 'btn-primary' : ''}" data-kb="50">Under 50 KB</button>
              <button type="button" class="btn btn-secondary btn-sm size-btn ${targetKb === 100 ? 'btn-primary' : ''}" data-kb="100">Under 100 KB</button>
            </div>
          </div>
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: var(--space-4); margin: var(--space-5) 0;">
          <div>
            <div style="font-size: var(--text-sm); font-weight: 600; margin-bottom: 6px;">Pehle (Before)</div>
            <canvas id="canvas-before" style="width: 100%; height: auto; border: 1px solid var(--border); border-radius: var(--radius-md, 8px); background: #fff;"></canvas>
          </div>
          <div>
            <div style="font-size: var(--text-sm); font-weight: 600; margin-bottom: 6px;">Baad mein (After — White Background)</div>
            <canvas id="canvas-after" style="width: 100%; height: auto; border: 1px solid var(--border); border-radius: var(--radius-md, 8px); background: #fff;"></canvas>
          </div>
        </div>

        <div class="result-card" style="margin-bottom: var(--space-6);">
          <div class="result-comparison">
            <div class="result-stat-box">
              <span class="stat-label">Output Dimensions</span>
              <span class="stat-value" style="font-size: var(--text-base);">${w} × ${h} px</span>
            </div>
            <div style="color: var(--border-strong);">•</div>
            <div class="result-stat-box">
              <span class="stat-label">Output Size</span>
              <span class="stat-value" id="res-filesize">Calculating...</span>
            </div>
          </div>
          <button id="btn-download" class="btn btn-primary btn-lg" style="width: 100%; max-width: 300px;" disabled>
            Download JPG (White Background)
          </button>
        </div>
      </div>
    `;

    containerEl.querySelector('#btn-change-file').addEventListener('click', () => renderInitialView());

    const slider = containerEl.querySelector('#slider-strength');
    slider.addEventListener('input', () => {
      strength = parseInt(slider.value, 10);
      containerEl.querySelector('#label-strength').textContent = strengthLabel();
      clearTimeout(processTimer);
      processTimer = setTimeout(processImage, 120);
    });

    containerEl.querySelectorAll('.size-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        targetKb = parseInt(btn.dataset.kb, 10);
        containerEl.querySelectorAll('.size-btn').forEach(b => b.classList.toggle('btn-primary', b === btn));
        containerEl.querySelector('#badge-size').textContent = targetKb ? 'Under ' + targetKb + ' KB' : 'Original quality';
        processImage();
      });
    });

    containerEl.querySelector('#btn-download').addEventListener('click', () => {
      if (!currentBlob) return;
      const url = URL.createObjectURL(currentBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'docvero-white-background.jpg';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      Toast.success('White background photo downloaded!');
    });

    processImage();
  }

  function strengthLabel() {
    if (strength < 35) return 'Halka (photo ke liye)';
    if (strength < 75) return 'Medium';
    return 'Zyada (signature/document ke liye)';
  }

  async function processImage() {
    const before = containerEl.querySelector('#canvas-before');
    const after = containerEl.querySelector('#canvas-after');
    const resFilesize = containerEl.querySelector('#res-filesize');
    const btnDownload = containerEl.querySelector('#btn-download');
    if (!before || !after) return;

    const { w, h } = outputDimensions();
    for (const canvas of [before, after]) {
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(originalImg, 0, 0, w, h);
    }

    applyWhiteBackground(after.getContext('2d'), w, h, strength);

    resFilesize.textContent = 'Calculating...';
    btnDownload.disabled = true;
    currentBlob = targetKb
      ? await generateStrictBlob(after, targetKb * 1024)
      : await new Promise(res => after.toBlob(res, 'image/jpeg', 0.92));
    resFilesize.textContent = targetKb
      ? `${formatBytes(currentBlob.size)} (Target: <${targetKb} KB)`
      : formatBytes(currentBlob.size);
    btnDownload.disabled = false;
  }

  // Strength-parameterized white background: threshold drops as strength
  // rises (gentle = only near-white pixels, strong = signature-paper clean
  // with ink darkening, like applySignatureContrast in form-photo-resizer).
  function applyWhiteBackground(ctx, width, height, strengthVal) {
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    const s = strengthVal / 100;
    const threshold = 200 - s * 110; // 200 gentle .. 90 strong
    const push = 0.55 + s * 0.45; // how hard light pixels go to white
    const darken = s > 0.6 ? (s - 0.6) / 0.4 : 0; // ink darkening at high strength

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const minChannel = Math.min(r, g, b);
      const brightness = 0.299 * r + 0.587 * g + 0.114 * b;

      if (minChannel > threshold) {
        const t = (minChannel - threshold) / (255 - threshold);
        const f = Math.min(1, t * 2.4 * push + (s > 0.9 && brightness > 160 ? 1 : 0));
        data[i] = r + (255 - r) * f;
        data[i + 1] = g + (255 - g) * f;
        data[i + 2] = b + (255 - b) * f;
      } else if (darken > 0 && brightness < 120) {
        const f = 1 - darken * 0.3;
        data[i] = r * f;
        data[i + 1] = g * f;
        data[i + 2] = b * f;
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }

  async function generateStrictBlob(canvas, maxBytes) {
    let minQ = 0.1;
    let maxQ = 0.95;
    let bestBlob = null;
    for (let i = 0; i < 7; i++) {
      const q = (minQ + maxQ) / 2;
      const blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', q));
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
