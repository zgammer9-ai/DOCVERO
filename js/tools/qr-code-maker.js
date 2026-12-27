/**
 * DOCVERO QR Code Maker
 * Create QR codes for text/links, WhatsApp, UPI payments and WiFi.
 * 100% client-side: the QR code is generated in your browser and your
 * text, phone number, UPI ID and WiFi password are never sent anywhere.
 *
 * QR library: qrcode-generator 1.4.4 by Kazuhiko Arase (MIT License),
 * vendored locally at /js/vendor/qrcode.min.js
 * Source: https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js
 * (upstream: https://github.com/kazuhikoarase/qrcode-generator)
 * API used: qrcode(typeNumber, errorCorrectionLevel), addData(), make(),
 * getModuleCount(), isDark(row, col). typeNumber 0 = auto-detect size.
 */

import { Toast } from '../ui/toast.js';
import { trackToolDownload } from '../ui/analytics.js';

let qrLibPromise = null;

function loadQrLibrary() {
  if (typeof window !== 'undefined' && typeof window.qrcode === 'function') {
    return Promise.resolve(window.qrcode);
  }
  if (qrLibPromise) return qrLibPromise;

  qrLibPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/js/vendor/qrcode.min.js';
    script.async = true;
    script.onload = () => {
      if (typeof window.qrcode === 'function') {
        // Enable proper UTF-8 encoding so Hindi text, ₹, emoji etc. work.
        if (window.qrcode.stringToBytesFuncs && window.qrcode.stringToBytesFuncs['UTF-8']) {
          window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs['UTF-8'];
        }
        resolve(window.qrcode);
      } else {
        qrLibPromise = null;
        reject(new Error('QR library loaded but did not initialise.'));
      }
    };
    script.onerror = () => {
      qrLibPromise = null; // allow a retry on the next attempt
      reject(new Error('Could not load the QR code library. Please check your connection and try again.'));
    };
    document.head.appendChild(script);
  });

  return qrLibPromise;
}

// Escape special characters in WiFi QR payloads: \ ; , : "
function escapeWifi(value) {
  return String(value).replace(/([\\;,:\"])/g, '\\$1');
}

export function initQrCodeMaker(containerEl) {
  let activeType = 'text'; // text | whatsapp | upi | wifi
  let downloadSize = 512;
  let currentQr = null; // last successfully generated QR object
  let currentPayload = '';
  let debounceTimer = null;
  let libReady = false;
  let libFailed = false;

  containerEl.innerHTML = `
    <div class="tool-header-section">
      <div class="breadcrumbs">
        <a href="/">Home</a>
        <span class="separator">/</span>
        <a href="/business-tools">For Business</a>
        <span class="separator">/</span>
        <span>QR Code Maker</span>
      </div>
      <h1 class="tool-main-heading">
        QR Code Maker
        <span class="badge badge-local">Processed locally in browser</span>
      </h1>
      <p class="tool-subheading">Create a free QR code for a link, WhatsApp chat, UPI payment or WiFi network. Your details stay on your device — nothing is uploaded to a server.</p>
    </div>

    <div class="tool-workspace">
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: var(--space-6); align-items: start;">

        <div>
          <div class="form-group" style="margin-bottom: var(--space-5);">
            <span class="form-label">QR Code Type</span>
            <div class="segmented-control" role="tablist" aria-label="QR code type" style="flex-wrap: wrap;">
              <button type="button" class="segmented-btn active" data-type="text" style="min-width: 96px;">Text / Link</button>
              <button type="button" class="segmented-btn" data-type="whatsapp" style="min-width: 96px;">WhatsApp</button>
              <button type="button" class="segmented-btn" data-type="upi" style="min-width: 96px;">UPI Payment</button>
              <button type="button" class="segmented-btn" data-type="wifi" style="min-width: 96px;">WiFi</button>
            </div>
          </div>

          <div data-panel="text">
            <div class="form-group">
              <label class="form-label" for="qr-text">Text or Link</label>
              <textarea id="qr-text" class="input-text" rows="4" placeholder="https://example.com" style="resize: vertical; min-height: 96px;"></textarea>
              <p class="form-hint">Paste a website link, or type any text. The QR code updates as you type.</p>
            </div>
          </div>

          <div data-panel="whatsapp" hidden>
            <div class="form-group" style="margin-bottom: var(--space-4);">
              <label class="form-label" for="qr-wa-phone">WhatsApp Number</label>
              <input type="tel" id="qr-wa-phone" class="input-text" inputmode="tel" autocomplete="tel" placeholder="9876543210" />
              <p class="form-hint" id="qr-wa-hint">Enter your 10-digit mobile number — India country code 91 is added automatically. Spaces and + are removed.</p>
            </div>
            <div class="form-group">
              <label class="form-label" for="qr-wa-message">Pre-filled Message <span class="form-hint">Optional</span></label>
              <textarea id="qr-wa-message" class="input-text" rows="3" placeholder="Hello, I would like to know more." style="resize: vertical;"></textarea>
              <p class="form-hint">This message will already be typed when someone scans the code.</p>
            </div>
          </div>

          <div data-panel="upi" hidden>
            <div class="form-group" style="margin-bottom: var(--space-4);">
              <label class="form-label" for="qr-upi-id">UPI ID</label>
              <input type="text" id="qr-upi-id" class="input-text" autocomplete="off" spellcheck="false" placeholder="yourname@okhdfcbank" />
              <p class="form-hint">Your UPI ID (VPA), for example yourname@okaxis or 9876543210@paytm.</p>
            </div>
            <div class="form-group" style="margin-bottom: var(--space-4);">
              <label class="form-label" for="qr-upi-name">Payee Name</label>
              <input type="text" id="qr-upi-name" class="input-text" autocomplete="name" placeholder="Your Name or Shop Name" />
              <p class="form-hint">Shown to the payer in their UPI app before they pay.</p>
            </div>
            <div class="form-group">
              <label class="form-label" for="qr-upi-amount">Amount (₹) <span class="form-hint">Optional</span></label>
              <input type="number" id="qr-upi-amount" class="input-text" inputmode="decimal" min="0" step="0.01" placeholder="Leave empty for any amount" />
              <p class="form-hint">Fix an amount, or leave it empty so the payer enters the amount.</p>
            </div>
          </div>

          <div data-panel="wifi" hidden>
            <div class="form-group" style="margin-bottom: var(--space-4);">
              <label class="form-label" for="qr-wifi-ssid">WiFi Network Name (SSID)</label>
              <input type="text" id="qr-wifi-ssid" class="input-text" autocomplete="off" spellcheck="false" placeholder="MyHomeWiFi" />
            </div>
            <div class="form-group" style="margin-bottom: var(--space-4);">
              <label class="form-label" for="qr-wifi-password">WiFi Password</label>
              <input type="text" id="qr-wifi-password" class="input-text" autocomplete="off" spellcheck="false" placeholder="Your WiFi password" />
              <p class="form-hint">Anyone who scans this code can join the network, so share it only with people you trust.</p>
            </div>
            <div class="form-group">
              <label class="form-label" for="qr-wifi-security">Security Type</label>
              <select id="qr-wifi-security" class="input-select">
                <option value="WPA" selected>WPA / WPA2 (most common)</option>
                <option value="WEP">WEP (older routers)</option>
                <option value="None">None (open network, no password)</option>
              </select>
            </div>
          </div>

          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: var(--space-4); margin-top: var(--space-5);">
            <div class="form-group">
              <span class="form-label">Download Size</span>
              <div class="segmented-control" aria-label="Download size">
                <button type="button" class="segmented-btn active" data-size="512">512 × 512</button>
                <button type="button" class="segmented-btn" data-size="1024">1024 × 1024</button>
              </div>
              <p class="form-hint">Use 1024 × 1024 for printing.</p>
            </div>
            <div class="form-group">
              <span class="form-label">Colours</span>
              <div style="display: flex; gap: var(--space-4); flex-wrap: wrap; align-items: center;">
                <label style="display: flex; align-items: center; gap: var(--space-2); font-size: var(--text-sm); color: var(--text-body);">
                  <input type="color" id="qr-fg" value="#000000" aria-label="QR code colour" style="width: 44px; height: 36px; padding: 2px; border: 1px solid var(--border); border-radius: var(--radius-md); background: var(--bg-surface); cursor: pointer;" />
                  <span>Code<br /><span class="form-hint" id="qr-fg-hex">#000000</span></span>
                </label>
                <label style="display: flex; align-items: center; gap: var(--space-2); font-size: var(--text-sm); color: var(--text-body);">
                  <input type="color" id="qr-bg" value="#ffffff" aria-label="Background colour" style="width: 44px; height: 36px; padding: 2px; border: 1px solid var(--border); border-radius: var(--radius-md); background: var(--bg-surface); cursor: pointer;" />
                  <span>Background<br /><span class="form-hint" id="qr-bg-hex">#ffffff</span></span>
                </label>
              </div>
              <p class="form-hint">Keep a dark code on a light background so scanners can read it.</p>
            </div>
          </div>
        </div>

        <div>
          <div class="result-card" style="flex-direction: column; align-items: center; text-align: center;">
            <div id="qr-preview-wrap" style="width: 100%; max-width: 320px; aspect-ratio: 1 / 1; display: flex; align-items: center; justify-content: center; background: #ffffff; border: 1px solid var(--border); border-radius: var(--radius-md); overflow: hidden;">
              <canvas id="qr-canvas" width="512" height="512" hidden style="width: 100%; height: 100%; display: block;" role="img" aria-label="QR code preview"></canvas>
              <p id="qr-placeholder" style="font-size: var(--text-sm); color: var(--text-muted); padding: var(--space-5); margin: 0;">Your QR code will appear here.<br />Start typing on the left to create one.</p>
            </div>
            <p id="qr-status" class="form-hint" aria-live="polite" style="min-height: 1.2em; margin: 0;"></p>
            <p id="qr-payload" class="form-hint" style="margin: 0; max-width: 100%; overflow-wrap: anywhere; font-family: var(--font-mono); font-size: var(--text-xs);" hidden></p>
            <div style="display: flex; gap: var(--space-3); flex-wrap: wrap; justify-content: center;">
              <button type="button" id="qr-download" class="btn btn-primary btn-lg" disabled>Download PNG</button>
              <button type="button" id="qr-reset-colours" class="btn btn-secondary btn-sm">Reset Colours</button>
            </div>
          </div>
        </div>

      </div>
    </div>

    <div class="tool-guide-section">
      <h2 class="tool-guide-title">QR Code Maker — common questions</h2>
      <div class="guide-faq-grid">
        <div class="faq-item">
          <div class="faq-q">Is my UPI ID or WiFi password sent to a server?</div>
          <div class="faq-a">No. The QR code is generated entirely in your browser. Your UPI ID, phone number and WiFi password never leave your device.</div>
        </div>
        <div class="faq-item">
          <div class="faq-q">How do I make a UPI payment QR code for my shop?</div>
          <div class="faq-a">Choose UPI Payment, enter your UPI ID and the name customers should see, and leave the amount empty so each customer enters what they owe. Download at 1024 × 1024 for a clear printed copy, and test it once with your own UPI app before displaying it.</div>
        </div>
        <div class="faq-item">
          <div class="faq-q">Why is my QR code not scanning?</div>
          <div class="faq-a">Use a dark code colour on a white or very light background, keep the white border (quiet zone) around the code when printing, and avoid shrinking a code that contains a lot of text. Very long text makes a denser code that needs a larger print size.</div>
        </div>
        <div class="faq-item">
          <div class="faq-q">Does a WiFi QR code work on all phones?</div>
          <div class="faq-a">Most Android phones and iPhones running iOS 11 or later can join a WiFi network by scanning the code with the camera. Older phones may only show the network name and password as text.</div>
        </div>
      </div>
    </div>
  `;

  const $ = (sel) => containerEl.querySelector(sel);
  const canvas = $('#qr-canvas');
  const placeholder = $('#qr-placeholder');
  const statusEl = $('#qr-status');
  const payloadEl = $('#qr-payload');
  const downloadBtn = $('#qr-download');
  const fgInput = $('#qr-fg');
  const bgInput = $('#qr-bg');

  // ---- Payload builders: return { value } | { empty: true } | { error } ----
  function buildPayload() {
    if (activeType === 'text') {
      const value = $('#qr-text').value.trim();
      if (!value) return { empty: true };
      return { value };
    }

    if (activeType === 'whatsapp') {
      const rawPhone = $('#qr-wa-phone').value.trim();
      const hintEl = $('#qr-wa-hint');
      if (!rawPhone) {
        if (hintEl) hintEl.textContent = 'Enter your 10-digit mobile number — India country code 91 is added automatically. Spaces and + are removed.';
        return { empty: true };
      }
      // Strip spaces, +, dashes etc.; a bare 10-digit Indian mobile
      // number gets the 91 country code automatically.
      let digits = rawPhone.replace(/\D/g, '');
      if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
      if (digits.length === 10) digits = '91' + digits;
      if (hintEl) {
        hintEl.textContent = digits.length >= 7 && digits.length <= 15
          ? 'QR code will open WhatsApp chat with: +' + digits
          : 'Enter your 10-digit mobile number — India country code 91 is added automatically.';
      }
      if (digits.length < 7 || digits.length > 15) {
        return { error: 'Enter a valid WhatsApp number (10-digit mobile number, or full number with country code).' };
      }
      const message = $('#qr-wa-message').value.trim();
      return { value: 'https://wa.me/' + digits + (message ? '?text=' + encodeURIComponent(message) : '') };
    }

    if (activeType === 'upi') {
      const upiId = $('#qr-upi-id').value.trim();
      const name = $('#qr-upi-name').value.trim();
      const amountRaw = $('#qr-upi-amount').value.trim();
      if (!upiId && !name && !amountRaw) return { empty: true };
      if (!upiId) return { error: 'Enter your UPI ID, for example yourname@okhdfcbank.' };
      if (!/^[^\s@]+@[^\s@]+$/.test(upiId)) {
        return { error: 'That UPI ID does not look right. It should look like yourname@okhdfcbank, with no spaces.' };
      }
      if (!name) return { error: 'Enter the payee name customers will see in their UPI app.' };
      let amountPart = '';
      if (amountRaw) {
        const amount = Number(amountRaw);
        if (!Number.isFinite(amount) || amount <= 0) {
          return { error: 'Enter a valid amount greater than ₹0, or leave the amount empty.' };
        }
        amountPart = '&am=' + amount.toFixed(2);
      }
      const pa = encodeURIComponent(upiId).replace(/%40/g, '@');
      return { value: 'upi://pay?pa=' + pa + '&pn=' + encodeURIComponent(name) + amountPart + '&cu=INR' };
    }

    // wifi
    const ssid = $('#qr-wifi-ssid').value;
    const password = $('#qr-wifi-password').value;
    const security = $('#qr-wifi-security').value;
    if (!ssid.trim() && !password) return { empty: true };
    if (!ssid.trim()) return { error: 'Enter your WiFi network name (SSID).' };
    if (security !== 'None' && !password) {
      return { error: 'Enter the WiFi password, or choose "None" for an open network.' };
    }
    if (security === 'None') {
      return { value: 'WIFI:T:nopass;S:' + escapeWifi(ssid) + ';;' };
    }
    return { value: 'WIFI:T:' + security + ';S:' + escapeWifi(ssid) + ';P:' + escapeWifi(password) + ';;' };
  }

  function setPlaceholder(message) {
    currentQr = null;
    currentPayload = '';
    canvas.hidden = true;
    placeholder.hidden = false;
    placeholder.textContent = message;
    payloadEl.hidden = true;
    payloadEl.textContent = '';
    downloadBtn.disabled = true;
  }

  // Draw a QR object onto a canvas at an exact pixel size, with a
  // 4-module quiet zone. Module edges are rounded to whole pixels so
  // the downloaded PNG stays sharp.
  function drawQr(targetCanvas, qr, sizePx, fg, bg) {
    const count = qr.getModuleCount();
    const quiet = 4;
    const total = count + quiet * 2;
    const cell = sizePx / total;
    targetCanvas.width = sizePx;
    targetCanvas.height = sizePx;
    const ctx = targetCanvas.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, sizePx, sizePx);
    ctx.fillStyle = fg;
    for (let row = 0; row < count; row++) {
      for (let col = 0; col < count; col++) {
        if (!qr.isDark(row, col)) continue;
        const x0 = Math.round((col + quiet) * cell);
        const x1 = Math.round((col + quiet + 1) * cell);
        const y0 = Math.round((row + quiet) * cell);
        const y1 = Math.round((row + quiet + 1) * cell);
        ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      }
    }
  }

  function updatePreview() {
    const fg = fgInput.value;
    const bg = bgInput.value;
    $('#qr-fg-hex').textContent = fg;
    $('#qr-bg-hex').textContent = bg;

    if (libFailed) {
      statusEl.textContent = 'The QR library could not be loaded. Please refresh the page and try again.';
      setPlaceholder('QR code unavailable right now. Please refresh the page.');
      return;
    }
    if (!libReady) {
      statusEl.textContent = 'Loading QR generator…';
      return;
    }

    const result = buildPayload();
    if (result.empty) {
      statusEl.textContent = '';
      setPlaceholder('Your QR code will appear here. Fill in the details to create one.');
      return;
    }
    if (result.error) {
      statusEl.textContent = result.error;
      setPlaceholder('Check the details on the left — your QR code will appear here once they are complete.');
      return;
    }
    if (fg.toLowerCase() === bg.toLowerCase()) {
      statusEl.textContent = 'The code and background colours are the same, so the QR code would be invisible. Choose different colours.';
      setPlaceholder('Choose different code and background colours to see your QR code.');
      return;
    }

    let qr;
    try {
      qr = window.qrcode(0, 'M'); // 0 = auto-detect the smallest size that fits
      qr.addData(result.value);
      qr.make();
    } catch (err) {
      statusEl.textContent = 'This content is too long for a QR code. Please shorten the text and try again.';
      setPlaceholder('Content is too long for a QR code. Please shorten it.');
      return;
    }

    currentQr = qr;
    currentPayload = result.value;
    drawQr(canvas, qr, 512, fg, bg);
    canvas.hidden = false;
    placeholder.hidden = true;
    statusEl.textContent = 'Ready — scan it with your phone camera to test before sharing.';
    payloadEl.hidden = false;
    payloadEl.textContent = result.value; // textContent: user input is never parsed as HTML
    downloadBtn.disabled = false;
  }

  function scheduleUpdate() {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(updatePreview, 150);
  }

  // ---- Type tabs ----
  containerEl.querySelectorAll('[data-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeType = btn.dataset.type;
      containerEl.querySelectorAll('[data-type]').forEach((b) => b.classList.toggle('active', b === btn));
      containerEl.querySelectorAll('[data-panel]').forEach((panel) => {
        panel.hidden = panel.dataset.panel !== activeType;
      });
      updatePreview();
    });
  });

  // ---- Size selector ----
  containerEl.querySelectorAll('[data-size]').forEach((btn) => {
    btn.addEventListener('click', () => {
      downloadSize = parseInt(btn.dataset.size, 10);
      containerEl.querySelectorAll('[data-size]').forEach((b) => b.classList.toggle('active', b === btn));
      downloadBtn.textContent = 'Download PNG (' + downloadSize + ' × ' + downloadSize + ')';
    });
  });
  downloadBtn.textContent = 'Download PNG (512 × 512)';

  // ---- Live updates from every input ----
  containerEl.querySelectorAll('input, textarea, select').forEach((el) => {
    el.addEventListener('input', scheduleUpdate);
    el.addEventListener('change', scheduleUpdate);
  });

  $('#qr-reset-colours').addEventListener('click', () => {
    fgInput.value = '#000000';
    bgInput.value = '#ffffff';
    updatePreview();
  });

  // ---- Download ----
  downloadBtn.addEventListener('click', () => {
    if (!currentQr) {
      Toast.error('Create a QR code first, then download it.');
      return;
    }
    const offscreen = document.createElement('canvas');
    drawQr(offscreen, currentQr, downloadSize, fgInput.value, bgInput.value);
    offscreen.toBlob((blob) => {
      if (!blob) {
        Toast.error('Could not create the PNG file. Please try again.');
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'docvero-qr-code.png';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      Toast.success('QR code downloaded (' + downloadSize + ' × ' + downloadSize + ' PNG).');
    }, 'image/png');
  });

  // ---- Load the vendored library, then render ----
  updatePreview();
  loadQrLibrary()
    .then(() => {
      libReady = true;
      updatePreview();
    })
    .catch((err) => {
      libFailed = true;
      Toast.error(err.message || 'Could not load the QR code library.');
      updatePreview();
    });
}
