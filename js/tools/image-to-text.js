/**
 * DOCVERO Image to Text (OCR)
 * Extract English and Hindi text from photos, screenshots and scanned
 * documents. OCR runs in the browser with Tesseract.js, which is lazy-loaded
 * from a CDN only when the user first extracts text. The image itself is
 * never uploaded; only the OCR engine and language data are downloaded.
 */

import { formatBytes, createDropzone } from '../ui/dropzone.js';
import { Toast } from '../ui/toast.js';
import { trackToolDownload } from '../ui/analytics.js';

const TESSERACT_CDN_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';

// Cached across mounts so the engine is downloaded only once per page load.
// Reset on failure so the user can retry.
let tesseractPromise = null;

function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (tesseractPromise) return tesseractPromise;

  tesseractPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = TESSERACT_CDN_URL;
    script.async = true;
    script.onload = () => {
      if (window.Tesseract) {
        resolve(window.Tesseract);
      } else {
        tesseractPromise = null;
        script.remove();
        reject(new Error('OCR engine loaded but did not initialise.'));
      }
    };
    script.onerror = () => {
      tesseractPromise = null;
      script.remove();
      reject(new Error('Could not download the OCR engine. Please check your internet connection and try again.'));
    };
    document.head.appendChild(script);
  });

  return tesseractPromise;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function initImageToText(containerEl) {
  let originalFile = null;
  let originalImg = null;
  let imageDataUrl = null;
  let language = 'eng';
  let isRunning = false;
  let runToken = 0; // guards against a stale run finishing after a file change

  renderInitialView();

  function headerHtml() {
    return `
      <div class="tool-header-section">
        <div class="breadcrumbs">
          <a href="/">Home</a>
          <span class="separator">/</span>
          <a href="/image-tools">Image Tools</a>
          <span class="separator">/</span>
          <span>Image to Text (OCR)</span>
        </div>
        <h1 class="tool-main-heading">
          Image to Text (OCR)
          <span class="badge badge-local">Processed locally in browser</span>
        </h1>
        <p class="tool-subheading">Extract English and Hindi text from a photo, screenshot or scanned document — free, with no sign-up. Works best on clear printed text; handwriting may not read well.</p>
      </div>
    `;
  }

  function noteHtml() {
    return `
      <p style="font-size: var(--text-sm); color: var(--text-muted); margin-top: var(--space-3);">
        Your image stays on your device — OCR runs in your browser. On first use, the OCR engine and language data (a few MB) are downloaded once, so the first extraction takes a little longer and needs an internet connection.
      </p>
    `;
  }

  function renderInitialView() {
    runToken++;
    isRunning = false;
    containerEl.innerHTML = `
      ${headerHtml()}

      <div id="dropzone-area"></div>
      ${noteHtml()}

      <div class="tool-guide-section">
        <h2 class="tool-guide-title">Common questions</h2>
        <div class="guide-faq-grid">
          <div class="faq-item">
            <div class="faq-q">How do I convert an image to text?</div>
            <div class="faq-a">Upload your image, choose the language of the text, and tap Extract Text. You can then edit, copy or download the result as a .txt file.</div>
          </div>
          <div class="faq-item">
            <div class="faq-q">Does it read Hindi text?</div>
            <div class="faq-a">Yes. Choose Hindi for Devanagari text, or English + Hindi if the image contains both languages. Choosing the correct language gives a much better result.</div>
          </div>
          <div class="faq-item">
            <div class="faq-q">Is my image uploaded to a server?</div>
            <div class="faq-a">No. The OCR runs in your browser and your image never leaves your device. Only the OCR engine and language data are downloaded on first use.</div>
          </div>
          <div class="faq-item">
            <div class="faq-q">Why is some text wrong or missing?</div>
            <div class="faq-a">Blurry, tilted, low-light or very small text is harder to read, and handwriting may not read well. A straight, well-lit, high-resolution photo of printed text gives the best result.</div>
          </div>
        </div>
      </div>
    `;

    createDropzone({
      containerEl: containerEl.querySelector('#dropzone-area'),
      accept: 'image/*',
      maxSizeBytes: 15 * 1024 * 1024,
      title: 'Drop your image here',
      subtitle: 'Photo, screenshot or scanned document',
      formatPills: ['English OCR', 'Hindi OCR', 'Zero Uploads'],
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
        imageDataUrl = e.target.result;
        renderWorkspace();
      };
      img.onerror = () => Toast.error('Failed to read image.');
      img.src = e.target.result;
    };
    reader.onerror = () => Toast.error('Failed to read image.');
    reader.readAsDataURL(file);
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
        <button id="btn-change-file" class="btn btn-secondary btn-sm">Upload different image</button>
      </div>

      <div class="tool-workspace">
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: var(--space-4); margin-bottom: var(--space-5);">
          <div>
            <div style="font-size: var(--text-sm); font-weight: 600; margin-bottom: 6px;">Your Image</div>
            <img id="img-preview" alt="Uploaded image preview"
              style="width: 100%; height: auto; max-height: 420px; object-fit: contain; border: 1px solid var(--border); border-radius: var(--radius-md, 8px); background: #fff;" />
          </div>
          <div>
            <div class="form-group">
              <label class="form-label" for="select-language">
                <span>Text Language</span>
                <span class="form-hint">Choose what is in the image</span>
              </label>
              <select id="select-language" class="input-select">
                <option value="eng">English</option>
                <option value="hin">Hindi</option>
                <option value="eng+hin">English + Hindi</option>
              </select>
              <p style="font-size: var(--text-sm); color: var(--text-muted); margin-top: 6px;">Picking the correct language improves accuracy. English + Hindi is best for mixed documents but takes a little longer.</p>
            </div>
            ${noteHtml()}
          </div>
        </div>

        <button id="btn-extract" class="btn btn-primary btn-lg" style="width: 100%; max-width: 320px;">
          Extract Text
        </button>

        <div id="ocr-progress" style="display: none; margin-top: var(--space-5);" aria-live="polite">
          <div style="display: flex; justify-content: space-between; gap: var(--space-3); flex-wrap: wrap; font-size: var(--text-sm); margin-bottom: 6px;">
            <span id="ocr-status" style="font-weight: 600;">Starting…</span>
            <span id="ocr-percent" style="color: var(--text-muted);">0%</span>
          </div>
          <div style="height: 10px; border: 1px solid var(--border); border-radius: var(--radius-pill, 999px); background: var(--bg-surface-subtle); overflow: hidden;">
            <div id="ocr-progress-fill" style="height: 100%; width: 0%; background: var(--primary); transition: width 200ms ease;"></div>
          </div>
          <p style="font-size: var(--text-sm); color: var(--text-muted); margin-top: 6px;">Please keep this tab open. Large or detailed images can take up to a minute.</p>
        </div>

        <div id="ocr-error" role="alert" style="display: none; margin-top: var(--space-5); padding: var(--space-4); border: 1px solid var(--border); border-radius: var(--radius-md, 8px); font-size: var(--text-sm);"></div>

        <div id="ocr-result" style="display: none; margin-top: var(--space-6);">
          <div class="form-group">
            <label class="form-label" for="textarea-result">
              <span>Extracted Text</span>
              <span class="form-hint" id="label-counts">0 words • 0 characters</span>
            </label>
            <textarea id="textarea-result" class="input-text" rows="10"
              placeholder="Extracted text will appear here. You can edit it before copying or downloading."
              style="min-height: 220px; line-height: 1.6; resize: vertical;"></textarea>
          </div>

          <div style="display: flex; gap: var(--space-3); flex-wrap: wrap; margin-top: var(--space-4);">
            <button id="btn-copy" class="btn btn-primary" disabled>Copy Text</button>
            <button id="btn-download-txt" class="btn btn-secondary" disabled>Download .txt</button>
          </div>
        </div>
      </div>
    `;

    containerEl.querySelector('#img-preview').src = imageDataUrl;
    const selectLanguage = containerEl.querySelector('#select-language');
    selectLanguage.value = language;
    selectLanguage.addEventListener('change', () => {
      language = selectLanguage.value;
    });

    containerEl.querySelector('#btn-change-file').addEventListener('click', () => {
      if (isRunning) return;
      renderInitialView();
    });

    containerEl.querySelector('#btn-extract').addEventListener('click', extractText);
    containerEl.querySelector('#textarea-result').addEventListener('input', updateCountsAndButtons);
    containerEl.querySelector('#btn-copy').addEventListener('click', copyText);
    containerEl.querySelector('#btn-download-txt').addEventListener('click', downloadText);
  }

  function setRunning(running) {
    isRunning = running;
    const btn = containerEl.querySelector('#btn-extract');
    if (btn) {
      btn.disabled = running;
      btn.textContent = running ? 'Extracting…' : 'Extract Text';
    }
    const selectLanguage = containerEl.querySelector('#select-language');
    if (selectLanguage) selectLanguage.disabled = running;
    const btnChange = containerEl.querySelector('#btn-change-file');
    if (btnChange) btnChange.disabled = running;
  }

  function showProgress(status, progress) {
    const wrap = containerEl.querySelector('#ocr-progress');
    if (!wrap) return;
    wrap.style.display = 'block';
    const percent = Math.max(0, Math.min(100, Math.round((progress || 0) * 100)));
    containerEl.querySelector('#ocr-status').textContent = friendlyStatus(status);
    containerEl.querySelector('#ocr-percent').textContent = percent + '%';
    containerEl.querySelector('#ocr-progress-fill').style.width = percent + '%';
  }

  function hideProgress() {
    const wrap = containerEl.querySelector('#ocr-progress');
    if (wrap) wrap.style.display = 'none';
  }

  function friendlyStatus(status) {
    const labels = {
      'loading tesseract core': 'Loading OCR engine…',
      'initializing tesseract': 'Preparing OCR engine…',
      'loading language traineddata': 'Downloading language data…',
      'initializing api': 'Preparing to read text…',
      'recognizing text': 'Reading text from image…'
    };
    if (labels[status]) return labels[status];
    if (!status) return 'Working…';
    return status.charAt(0).toUpperCase() + status.slice(1) + '…';
  }

  function showError(message) {
    const errorEl = containerEl.querySelector('#ocr-error');
    if (errorEl) {
      errorEl.textContent = message;
      errorEl.style.display = 'block';
    }
  }

  function hideError() {
    const errorEl = containerEl.querySelector('#ocr-error');
    if (errorEl) errorEl.style.display = 'none';
  }

  async function extractText() {
    if (isRunning || !imageDataUrl) return;
    const token = ++runToken;
    hideError();
    setRunning(true);
    showProgress('loading tesseract core', 0);

    try {
      const Tesseract = await loadTesseract();
      if (token !== runToken) return;

      const result = await Tesseract.recognize(imageDataUrl, language, {
        logger: (m) => {
          if (token === runToken && m && m.status) showProgress(m.status, m.progress);
        }
      });
      if (token !== runToken) return;

      const text = (result && result.data && result.data.text ? result.data.text : '').trim();
      const resultWrap = containerEl.querySelector('#ocr-result');
      const textarea = containerEl.querySelector('#textarea-result');
      if (resultWrap && textarea) {
        resultWrap.style.display = 'block';
        textarea.value = text;
        updateCountsAndButtons();
      }

      if (text) {
        Toast.success('Text extracted successfully!');
      } else {
        showError('No text could be detected in this image. Try a clearer, straighter photo, or check that the selected language matches the text, then extract again.');
        Toast.info('No text was detected in this image.');
      }
    } catch (err) {
      if (token !== runToken) return;
      const message = err && err.message
        ? err.message
        : 'Text extraction failed. Please check your connection and try again, or upload a different image.';
      showError(message + ' You can tap Extract Text to retry, or upload a different image.');
      Toast.error('Text extraction failed. Please try again.');
    } finally {
      if (token === runToken) {
        hideProgress();
        setRunning(false);
      }
    }
  }

  function updateCountsAndButtons() {
    const textarea = containerEl.querySelector('#textarea-result');
    if (!textarea) return;
    const text = textarea.value;
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const label = containerEl.querySelector('#label-counts');
    if (label) {
      label.textContent = words + (words === 1 ? ' word' : ' words') + ' • ' +
        text.length + (text.length === 1 ? ' character' : ' characters');
    }
    const hasText = text.trim().length > 0;
    const btnCopy = containerEl.querySelector('#btn-copy');
    const btnDownload = containerEl.querySelector('#btn-download-txt');
    if (btnCopy) btnCopy.disabled = !hasText;
    if (btnDownload) btnDownload.disabled = !hasText;
  }

  async function copyText() {
    const textarea = containerEl.querySelector('#textarea-result');
    if (!textarea || !textarea.value.trim()) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(textarea.value);
      } else {
        throw new Error('Clipboard API unavailable');
      }
      Toast.success('Text copied to clipboard!');
    } catch (err) {
      // Fallback for older browsers / non-secure contexts.
      textarea.focus();
      textarea.select();
      let copied = false;
      try {
        copied = document.execCommand('copy');
      } catch (e) {
        copied = false;
      }
      if (copied) {
        Toast.success('Text copied to clipboard!');
      } else {
        Toast.error('Copy failed. Please select the text and copy it manually.');
      }
    }
  }

  function downloadText() {
    const textarea = containerEl.querySelector('#textarea-result');
    if (!textarea || !textarea.value.trim()) return;
    const blob = new Blob([textarea.value], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'docvero-extracted-text.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    trackToolDownload('image-to-text');
    Toast.success('Text file downloaded!');
  }
}
