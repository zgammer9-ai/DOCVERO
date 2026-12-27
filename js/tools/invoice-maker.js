/**
 * DOCVERO Invoice Maker
 * Create a clean invoice with items, GST and totals, preview it live
 * and download it as a PDF. 100% client-side — nothing is uploaded.
 */

import { Toast } from '../ui/toast.js';
import { trackToolDownload } from '../ui/analytics.js';
import { loadPdfLib } from '../ui/lazy-vendor.js';

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInr(amount) {
  const n = Number.isFinite(amount) ? amount : 0;
  return '₹' + n.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

export function initInvoiceMaker(containerEl) {
  const today = new Date();
  const todayStr = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0')
  ].join('-');

  const state = {
    businessName: '',
    businessContact: '',
    customerName: '',
    invoiceNumber: 'INV-001',
    date: todayStr,
    gstPct: 0,
    notes: '',
    items: [{ name: '', qty: 1, rate: '' }]
  };

  renderView();

  function headerHtml() {
    return `
      <div class="tool-header-section">
        <div class="breadcrumbs">
          <a href="/">Home</a>
          <span class="separator">/</span>
          <a href="/business-tools">For Business</a>
          <span class="separator">/</span>
          <span>Invoice Maker</span>
        </div>
        <h1 class="tool-main-heading">
          Invoice Maker
          <span class="badge badge-local">Processed locally in browser</span>
        </h1>
        <p class="tool-subheading">Create a professional invoice for your shop or freelance work — add items, GST and totals are calculated automatically, then download a clean PDF. Free, no sign-up.</p>
      </div>
    `;
  }

  function renderView() {
    containerEl.innerHTML = `
      ${headerHtml()}

      <div class="tool-workspace">
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr)); gap: var(--space-6); align-items: start;">

          <div>
            <div class="controls-grid">
              <div class="form-group">
                <label class="form-label" for="inv-business"><span>Your Business Name *</span></label>
                <input type="text" id="inv-business" class="input-text" placeholder="e.g. Sharma General Store" autocomplete="organization" />
              </div>
              <div class="form-group">
                <label class="form-label" for="inv-business-contact"><span>Business Address / Phone <span class="form-hint">(optional)</span></span></label>
                <textarea id="inv-business-contact" class="input-text" rows="2" placeholder="Shop address, phone, GSTIN"></textarea>
              </div>
              <div class="form-group">
                <label class="form-label" for="inv-customer"><span>Customer Name *</span></label>
                <input type="text" id="inv-customer" class="input-text" placeholder="Who is this invoice for?" autocomplete="off" />
              </div>
              <div style="display: flex; flex-wrap: wrap; gap: var(--space-3);">
                <div class="form-group" style="flex: 1 1 130px;">
                  <label class="form-label" for="inv-number"><span>Invoice Number</span></label>
                  <input type="text" id="inv-number" class="input-text" value="${escapeHtml(state.invoiceNumber)}" />
                </div>
                <div class="form-group" style="flex: 1 1 130px;">
                  <label class="form-label" for="inv-date"><span>Date</span></label>
                  <input type="date" id="inv-date" class="input-text" value="${escapeHtml(state.date)}" />
                </div>
                <div class="form-group" style="flex: 1 1 100px;">
                  <label class="form-label" for="inv-gst"><span>GST % <span class="form-hint">(optional)</span></span></label>
                  <input type="number" id="inv-gst" class="input-text" min="0" max="100" step="0.5" value="0" />
                </div>
              </div>
            </div>

            <h2 style="font-size: var(--text-lg, 1.125rem); margin: var(--space-5) 0 var(--space-3);">Items</h2>
            <div id="inv-items"></div>
            <button type="button" id="btn-add-item" class="btn btn-secondary btn-sm" style="margin-top: var(--space-3);">+ Add Item</button>

            <div class="form-group" style="margin-top: var(--space-5);">
              <label class="form-label" for="inv-notes"><span>Notes <span class="form-hint">(optional)</span></span></label>
              <textarea id="inv-notes" class="input-text" rows="2" placeholder="e.g. Payment due within 7 days. Thank you!"></textarea>
            </div>

            <div class="result-card" style="margin-top: var(--space-5);">
              <div id="inv-totals" style="font-size: var(--text-base); margin-bottom: var(--space-4);"></div>
              <div style="display: flex; flex-wrap: wrap; gap: var(--space-3);">
                <button id="btn-download" class="btn btn-primary btn-lg" style="flex: 1 1 200px;">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                    <polyline points="7 10 12 15 17 10"></polyline>
                    <line x1="12" y1="15" x2="12" y2="3"></line>
                  </svg>
                  Download Invoice PDF
                </button>
                <button id="btn-print" class="btn btn-secondary btn-lg">Print</button>
              </div>
            </div>
          </div>

          <div>
            <h2 style="font-size: var(--text-lg, 1.125rem); margin: 0 0 var(--space-3);">Preview</h2>
            <div id="inv-preview"></div>
            <p style="font-size: var(--text-sm); color: var(--text-muted); margin-top: var(--space-2);">The preview updates as you type. The downloaded PDF uses the same layout on A4.</p>
          </div>

        </div>
      </div>

      <div class="tool-guide-section">
        <h2 class="tool-guide-title">Invoicing — common questions</h2>
        <div class="guide-faq-grid">
          <div class="faq-item">
            <div class="faq-q">How do I make an invoice for my shop?</div>
            <div class="faq-a">Enter your business name, the customer name and your items with quantity and rate. Totals and GST are calculated automatically — then download the PDF and share it on WhatsApp or print it.</div>
          </div>
          <div class="faq-item">
            <div class="faq-q">How is GST calculated?</div>
            <div class="faq-a">Enter your GST percentage (for example 18) and it is applied on the subtotal. Leave it at 0 if you do not charge GST. You can add your GSTIN in the business address box.</div>
          </div>
          <div class="faq-item">
            <div class="faq-q">Is my business data stored anywhere?</div>
            <div class="faq-a">No. The invoice is created entirely in your browser. Nothing you type is uploaded or saved on a server.</div>
          </div>
          <div class="faq-item">
            <div class="faq-q">Can I add many items?</div>
            <div class="faq-a">Yes — use the Add Item button for as many rows as you need. Long invoices automatically continue on extra pages in the PDF.</div>
          </div>
        </div>
      </div>
    `;

    bindEvents();
    renderItems();
    updateOutputs();
  }

  function bindEvents() {
    const bind = (id, key, transform) => {
      containerEl.querySelector(id).addEventListener('input', (e) => {
        state[key] = transform ? transform(e.target.value) : e.target.value;
        updateOutputs();
      });
    };
    bind('#inv-business', 'businessName');
    bind('#inv-business-contact', 'businessContact');
    bind('#inv-customer', 'customerName');
    bind('#inv-number', 'invoiceNumber');
    bind('#inv-date', 'date');
    bind('#inv-notes', 'notes');
    bind('#inv-gst', 'gstPct', (v) => {
      const n = parseFloat(v);
      return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0;
    });

    containerEl.querySelector('#btn-add-item').addEventListener('click', () => {
      state.items.push({ name: '', qty: 1, rate: '' });
      renderItems();
      updateOutputs();
      const rows = containerEl.querySelectorAll('.inv-item-name');
      if (rows.length) rows[rows.length - 1].focus();
    });

    containerEl.querySelector('#btn-download').addEventListener('click', downloadPdf);
    containerEl.querySelector('#btn-print').addEventListener('click', printInvoice);
  }

  function renderItems() {
    const wrap = containerEl.querySelector('#inv-items');
    wrap.innerHTML = state.items.map((item, i) => `
      <div style="display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: flex-end; border: 1px solid var(--border); border-radius: var(--radius-md, 8px); padding: var(--space-3); margin-bottom: var(--space-2);">
        <div class="form-group" style="flex: 1 1 150px; margin: 0;">
          <label class="form-label" for="item-name-${i}"><span>Item ${i + 1}</span></label>
          <input type="text" id="item-name-${i}" class="input-text inv-item-name" data-index="${i}" placeholder="Item or service name" value="${escapeHtml(item.name)}" />
        </div>
        <div class="form-group" style="flex: 0 1 76px; margin: 0;">
          <label class="form-label" for="item-qty-${i}"><span>Qty</span></label>
          <input type="number" id="item-qty-${i}" class="input-text inv-item-qty" data-index="${i}" min="0" step="any" value="${escapeHtml(item.qty)}" />
        </div>
        <div class="form-group" style="flex: 0 1 104px; margin: 0;">
          <label class="form-label" for="item-rate-${i}"><span>Rate (₹)</span></label>
          <input type="number" id="item-rate-${i}" class="input-text inv-item-rate" data-index="${i}" min="0" step="any" placeholder="0" value="${escapeHtml(item.rate)}" />
        </div>
        <div class="form-group" style="flex: 0 1 104px; margin: 0;">
          <label class="form-label"><span>Amount</span></label>
          <div class="inv-item-amount" data-index="${i}" style="padding: 10px 0; font-weight: 600; text-align: right;">${formatInr(itemAmount(item))}</div>
        </div>
        <button type="button" class="btn btn-secondary btn-sm inv-item-remove" data-index="${i}" aria-label="Remove item ${i + 1}" ${state.items.length === 1 ? 'disabled' : ''} style="margin-bottom: 4px;">✕</button>
      </div>
    `).join('');

    wrap.querySelectorAll('.inv-item-name').forEach(input => {
      input.addEventListener('input', () => {
        state.items[Number(input.dataset.index)].name = input.value;
        updateOutputs();
      });
    });
    wrap.querySelectorAll('.inv-item-qty').forEach(input => {
      input.addEventListener('input', () => {
        state.items[Number(input.dataset.index)].qty = input.value;
        updateOutputs();
      });
    });
    wrap.querySelectorAll('.inv-item-rate').forEach(input => {
      input.addEventListener('input', () => {
        state.items[Number(input.dataset.index)].rate = input.value;
        updateOutputs();
      });
    });
    wrap.querySelectorAll('.inv-item-remove').forEach(btn => {
      btn.addEventListener('click', () => {
        if (state.items.length <= 1) return;
        state.items.splice(Number(btn.dataset.index), 1);
        renderItems();
        updateOutputs();
      });
    });
  }

  function itemAmount(item) {
    const qty = parseFloat(item.qty);
    const rate = parseFloat(item.rate);
    if (!Number.isFinite(qty) || !Number.isFinite(rate)) return 0;
    return Math.max(0, qty) * Math.max(0, rate);
  }

  function totals() {
    const subtotal = state.items.reduce((sum, item) => sum + itemAmount(item), 0);
    const gstAmount = subtotal * (state.gstPct / 100);
    return { subtotal, gstAmount, grandTotal: subtotal + gstAmount };
  }

  function displayDate() {
    if (!state.date) return '';
    const d = new Date(state.date + 'T00:00:00');
    if (Number.isNaN(d.getTime())) return state.date;
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function updateOutputs() {
    // Per-row amounts (without re-rendering rows, so typing keeps focus)
    containerEl.querySelectorAll('.inv-item-amount').forEach(el => {
      const item = state.items[Number(el.dataset.index)];
      if (item) el.textContent = formatInr(itemAmount(item));
    });

    const { subtotal, gstAmount, grandTotal } = totals();
    containerEl.querySelector('#inv-totals').innerHTML = `
      <div style="display: flex; justify-content: space-between; padding: 2px 0;"><span>Subtotal</span><span>${formatInr(subtotal)}</span></div>
      ${state.gstPct > 0 ? `<div style="display: flex; justify-content: space-between; padding: 2px 0;"><span>GST (${escapeHtml(state.gstPct)}%)</span><span>${formatInr(gstAmount)}</span></div>` : ''}
      <div style="display: flex; justify-content: space-between; padding: 6px 0 0; margin-top: 6px; border-top: 1px solid var(--border); font-weight: 700; font-size: var(--text-lg, 1.125rem);"><span>Grand Total</span><span>${formatInr(grandTotal)}</span></div>
    `;

    containerEl.querySelector('#inv-preview').innerHTML = previewHtml();
  }

  // Fully inline-styled so the same markup works in the print window.
  function previewHtml() {
    const { subtotal, gstAmount, grandTotal } = totals();
    const rows = state.items.map(item => `
      <tr>
        <td style="padding: 8px 10px; border-bottom: 1px solid #e5e7eb;">${escapeHtml(item.name) || '<span style="color:#9ca3af;">Item</span>'}</td>
        <td style="padding: 8px 10px; border-bottom: 1px solid #e5e7eb; text-align: right;">${escapeHtml(item.qty === '' ? '0' : item.qty)}</td>
        <td style="padding: 8px 10px; border-bottom: 1px solid #e5e7eb; text-align: right;">${formatInr(parseFloat(item.rate) || 0)}</td>
        <td style="padding: 8px 10px; border-bottom: 1px solid #e5e7eb; text-align: right;">${formatInr(itemAmount(item))}</td>
      </tr>
    `).join('');

    const contactLines = state.businessContact.trim()
      ? state.businessContact.trim().split('\n').map(line => `<div>${escapeHtml(line)}</div>`).join('')
      : '';

    return `
      <div style="background: #ffffff; color: #111827; border: 1px solid #e5e7eb; border-radius: 10px; padding: 26px; font-family: Arial, Helvetica, sans-serif; box-shadow: 0 2px 10px rgba(0,0,0,0.06);">
        <div style="display: flex; flex-wrap: wrap; justify-content: space-between; gap: 14px; border-bottom: 2px solid #111827; padding-bottom: 14px;">
          <div style="min-width: 0;">
            <div style="font-size: 21px; font-weight: 700; overflow-wrap: anywhere;">${escapeHtml(state.businessName.trim()) || 'Your Business Name'}</div>
            <div style="font-size: 13px; color: #4b5563; margin-top: 3px; overflow-wrap: anywhere;">${contactLines}</div>
          </div>
          <div style="text-align: right;">
            <div style="font-size: 21px; font-weight: 700; letter-spacing: 1px;">INVOICE</div>
            <div style="font-size: 13px; color: #4b5563; margin-top: 3px;">
              <div>No: ${escapeHtml(state.invoiceNumber.trim() || '—')}</div>
              <div>Date: ${escapeHtml(displayDate() || '—')}</div>
            </div>
          </div>
        </div>

        <div style="margin: 16px 0;">
          <div style="font-size: 12px; font-weight: 700; letter-spacing: 0.6px; color: #6b7280;">BILLED TO</div>
          <div style="font-size: 16px; font-weight: 600; margin-top: 2px; overflow-wrap: anywhere;">${escapeHtml(state.customerName.trim()) || 'Customer Name'}</div>
        </div>

        <div style="overflow-x: auto;">
          <table style="width: 100%; min-width: 320px; border-collapse: collapse; font-size: 14px;">
            <thead>
              <tr style="background: #f3f4f6;">
                <th style="padding: 8px 10px; text-align: left;">Item</th>
                <th style="padding: 8px 10px; text-align: right;">Qty</th>
                <th style="padding: 8px 10px; text-align: right;">Rate</th>
                <th style="padding: 8px 10px; text-align: right;">Amount</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>

        <div style="margin-left: auto; width: min(280px, 100%); margin-top: 14px; font-size: 14px;">
          <div style="display: flex; justify-content: space-between; padding: 3px 0;"><span>Subtotal</span><span>${formatInr(subtotal)}</span></div>
          ${state.gstPct > 0 ? `<div style="display: flex; justify-content: space-between; padding: 3px 0;"><span>GST (${escapeHtml(state.gstPct)}%)</span><span>${formatInr(gstAmount)}</span></div>` : ''}
          <div style="display: flex; justify-content: space-between; padding: 8px 0 0; margin-top: 6px; border-top: 2px solid #111827; font-weight: 700; font-size: 17px;"><span>Grand Total</span><span>${formatInr(grandTotal)}</span></div>
        </div>

        ${state.notes.trim() ? `
          <div style="margin-top: 20px; font-size: 13px; color: #4b5563; border-top: 1px solid #e5e7eb; padding-top: 12px; white-space: pre-wrap; overflow-wrap: anywhere;">${escapeHtml(state.notes.trim())}</div>
        ` : ''}
      </div>
    `;
  }

  function validate() {
    if (!state.businessName.trim()) {
      Toast.error('Please enter your business name.');
      containerEl.querySelector('#inv-business').focus();
      return false;
    }
    if (!state.customerName.trim()) {
      Toast.error('Please enter the customer name.');
      containerEl.querySelector('#inv-customer').focus();
      return false;
    }
    const namedItems = state.items.filter(item => item.name.trim());
    if (namedItems.length === 0) {
      Toast.error('Please add at least one item with a name.');
      const first = containerEl.querySelector('.inv-item-name');
      if (first) first.focus();
      return false;
    }
    if (namedItems.some(item => !(parseFloat(item.rate) > 0))) {
      Toast.error('Please enter a rate greater than 0 for every named item.');
      return false;
    }
    return true;
  }

  function printInvoice() {
    if (!validate()) return;
    const win = window.open('', '_blank');
    if (!win) {
      Toast.error('Print window was blocked. Please allow pop-ups, or download the PDF instead.');
      return;
    }
    win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Invoice ${escapeHtml(state.invoiceNumber.trim())}</title></head><body style="margin: 24px;">${previewHtml()}<script>window.onload = function () { window.print(); };<\/script></body></html>`);
    win.document.close();
  }

  async function downloadPdf() {
    if (!validate()) return;
    const btn = containerEl.querySelector('#btn-download');
    btn.disabled = true;
    try {
      const blob = await buildInvoicePdf();
      const safeNumber = state.invoiceNumber.trim().replace(/[^a-zA-Z0-9-_]+/g, '-').replace(/^-+|-+$/g, '');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = safeNumber ? `docvero-invoice-${safeNumber}.pdf` : 'docvero-invoice.pdf';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      trackToolDownload('invoice-maker');
      Toast.success('Invoice PDF downloaded.');
    } catch (err) {
      console.error(err);
      Toast.error('Could not create the invoice PDF. Please try again.');
    } finally {
      btn.disabled = false;
    }
  }

  // The invoice is rendered to canvas pages and embedded as images in
  // the PDF. This keeps the ₹ symbol and Hindi (Devanagari) names exact,
  // which pdf-lib standard fonts cannot draw. Text in the PDF is an
  // image, so it is not selectable — the Print button keeps selectable
  // text via the browser.
  async function buildInvoicePdf() {
    const { PDFDocument } = await loadPdfLib();
    const doc = await PDFDocument.create();

    const W = 1240; // A4 at ~150 dpi
    const H = 1754;
    const MARGIN = 100;
    const RIGHT = W - MARGIN;
    const ink = '#111827';
    const grey = '#4b5563';
    const lightGrey = '#f3f4f6';
    const lineGrey = '#e5e7eb';
    const FONT = 'Arial, Helvetica, sans-serif';

    let canvas, ctx, y;

    function newPage() {
      canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);
      ctx.textBaseline = 'top';
      y = MARGIN;
    }

    async function flushPage() {
      const blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.92));
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const img = await doc.embedJpg(bytes);
      const page = doc.addPage([595.28, 841.89]); // A4 points
      page.drawImage(img, { x: 0, y: 0, width: 595.28, height: 841.89 });
    }

    function setFont(size, bold) {
      ctx.font = (bold ? '700 ' : '400 ') + size + 'px ' + FONT;
    }

    function wrapText(text, size, bold, maxWidth, maxLines) {
      setFont(size, bold);
      const words = String(text == null ? '' : text).split(/\s+/).filter(Boolean);
      const lines = [];
      let line = '';
      const pushWord = (word) => {
        // Break a single over-long word by characters.
        let chunk = '';
        for (const ch of word) {
          if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        return chunk;
      };
      for (const word of words) {
        const candidate = line ? line + ' ' + word : word;
        if (ctx.measureText(candidate).width <= maxWidth) {
          line = candidate;
        } else {
          if (line) lines.push(line);
          line = ctx.measureText(word).width > maxWidth ? pushWord(word) : word;
        }
        if (maxLines && lines.length >= maxLines) break;
      }
      if (line && (!maxLines || lines.length < maxLines)) lines.push(line);
      if (maxLines && lines.length === maxLines) {
        const joined = lines.join(' ');
        if (joined.length < words.join(' ').length) {
          let last = lines[maxLines - 1];
          setFont(size, bold);
          while (last.length > 1 && ctx.measureText(last + '…').width > maxWidth) last = last.slice(0, -1);
          lines[maxLines - 1] = last + '…';
        }
      }
      return lines.length ? lines : [''];
    }

    function drawLeft(text, x, size, bold, color) {
      setFont(size, bold);
      ctx.fillStyle = color || ink;
      ctx.textAlign = 'left';
      ctx.fillText(text, x, y);
    }

    function drawRight(text, xRight, size, bold, color) {
      setFont(size, bold);
      ctx.fillStyle = color || ink;
      ctx.textAlign = 'right';
      ctx.fillText(text, xRight, y);
      ctx.textAlign = 'left';
    }

    function hLine(x1, x2, thickness, color) {
      ctx.strokeStyle = color;
      ctx.lineWidth = thickness;
      ctx.beginPath();
      ctx.moveTo(x1, y);
      ctx.lineTo(x2, y);
      ctx.stroke();
    }

    newPage();

    // ---- Header: business (left) + INVOICE (right) ----
    const headerTop = y;
    for (const line of wrapText(state.businessName.trim(), 42, true, 620, 2)) {
      drawLeft(line, MARGIN, 42, true, ink);
      y += 50;
    }
    if (state.businessContact.trim()) {
      for (const rawLine of state.businessContact.trim().split('\n')) {
        for (const line of wrapText(rawLine, 24, false, 620, 2)) {
          drawLeft(line, MARGIN, 24, false, grey);
          y += 32;
        }
      }
    }
    const leftBottom = y;

    y = headerTop;
    drawRight('INVOICE', RIGHT, 42, true, ink);
    y += 62;
    drawRight('No: ' + (state.invoiceNumber.trim() || '—'), RIGHT, 25, false, grey);
    y += 36;
    drawRight('Date: ' + (displayDate() || '—'), RIGHT, 25, false, grey);
    y += 36;

    y = Math.max(leftBottom, y) + 18;
    hLine(MARGIN, RIGHT, 4, ink);
    y += 34;

    // ---- Billed to ----
    drawLeft('BILLED TO', MARGIN, 22, true, grey);
    y += 34;
    for (const line of wrapText(state.customerName.trim(), 32, true, 900, 2)) {
      drawLeft(line, MARGIN, 32, true, ink);
      y += 40;
    }
    y += 24;

    // ---- Items table ----
    const colItemX = MARGIN + 16;
    const colQtyRight = 790;
    const colRateRight = 965;
    const colAmountRight = RIGHT - 16;
    const itemTextWidth = colQtyRight - colItemX - 110;

    async function drawTableHeader() {
      ctx.fillStyle = lightGrey;
      ctx.fillRect(MARGIN, y - 8, RIGHT - MARGIN, 52);
      drawLeft('Item', colItemX, 25, true, ink);
      drawRight('Qty', colQtyRight, 25, true, ink);
      drawRight('Rate', colRateRight, 25, true, ink);
      drawRight('Amount', colAmountRight, 25, true, ink);
      y += 56;
    }

    await drawTableHeader();

    const pdfItems = state.items.filter(item => item.name.trim() || itemAmount(item) > 0);
    for (const item of pdfItems) {
      const nameLines = wrapText(item.name.trim() || 'Item', 25, false, itemTextWidth, 3);
      const rowHeight = Math.max(48, nameLines.length * 32 + 16);
      if (y + rowHeight > H - MARGIN - 220) {
        await flushPage();
        newPage();
        await drawTableHeader();
      }
      const rowTop = y;
      for (const line of nameLines) {
        drawLeft(line, colItemX, 25, false, ink);
        y += 32;
      }
      y = rowTop;
      drawRight(String(item.qty === '' ? 0 : item.qty), colQtyRight, 25, false, ink);
      drawRight(formatInr(parseFloat(item.rate) || 0), colRateRight, 25, false, ink);
      drawRight(formatInr(itemAmount(item)), colAmountRight, 25, false, ink);
      y = rowTop + rowHeight;
      hLine(MARGIN, RIGHT, 1.5, lineGrey);
      y += 14;
    }

    // ---- Totals ----
    const { subtotal, gstAmount, grandTotal } = totals();
    const totalsHeight = state.gstPct > 0 ? 190 : 140;
    if (y + totalsHeight > H - MARGIN) {
      await flushPage();
      newPage();
    }
    y += 16;
    const labelX = RIGHT - 500;
    const drawTotalRow = (label, value, size, bold) => {
      drawLeft(label, labelX, size, bold, ink);
      drawRight(value, colAmountRight, size, bold, ink);
      y += size + 18;
    };
    drawTotalRow('Subtotal', formatInr(subtotal), 26, false);
    if (state.gstPct > 0) {
      drawTotalRow('GST (' + state.gstPct + '%)', formatInr(gstAmount), 26, false);
    }
    hLine(labelX, RIGHT, 3, ink);
    y += 14;
    drawTotalRow('Grand Total', formatInr(grandTotal), 34, true);

    // ---- Notes ----
    if (state.notes.trim()) {
      y += 30;
      for (const rawLine of state.notes.trim().split('\n')) {
        for (const line of wrapText(rawLine, 24, false, RIGHT - MARGIN, 6)) {
          if (y + 34 > H - MARGIN) {
            await flushPage();
            newPage();
          }
          drawLeft(line, MARGIN, 24, false, grey);
          y += 34;
        }
      }
    }

    await flushPage();
    const bytes = await doc.save();
    return new Blob([bytes], { type: 'application/pdf' });
  }

}
