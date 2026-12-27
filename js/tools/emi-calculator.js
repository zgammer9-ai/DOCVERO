/**
 * DOCVERO EMI Calculator
 * Calculate the monthly EMI, total interest and total payment for a
 * home, car or personal loan, with a year-wise repayment summary.
 * 100% client-side — your figures never leave your device.
 *
 * Formula (reducing balance): EMI = P × r × (1 + r)^n / ((1 + r)^n − 1)
 * where P = loan amount, r = monthly interest rate, n = number of months.
 */

import { Toast } from '../ui/toast.js';
import { trackToolUse } from '../ui/analytics.js';

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0
});

function formatInr(value) {
  return inrFormatter.format(Math.round(value));
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function initEmiCalculator(containerEl) {
  // Canonical state. Tenure is always stored in months; the Years/Months
  // toggle only changes how it is displayed and edited.
  let loanAmount = 500000;
  let annualRate = 10; // percent per year
  let tenureMonths = 60;
  let tenureUnit = 'years'; // years | months
  let usageTracked = false;
  function trackUsageOnce() {
    if (usageTracked) return;
    usageTracked = true;
    trackToolUse('emi-calculator');
  }

  const LIMITS = {
    amount: { min: 10000, max: 10000000 },
    rate: { min: 0, max: 30 },
    months: { min: 1, max: 360 }
  };

  containerEl.innerHTML = `
    <div class="tool-header-section">
      <div class="breadcrumbs">
        <a href="/">Home</a>
        <span class="separator">/</span>
        <a href="/business-tools">For Business</a>
        <span class="separator">/</span>
        <span>EMI Calculator</span>
      </div>
      <h1 class="tool-main-heading">
        EMI Calculator
        <span class="badge badge-local">Processed locally in browser</span>
      </h1>
      <p class="tool-subheading">Work out the monthly EMI, total interest and total payment for a home, car or personal loan. Move the sliders or type your figures — results update instantly.</p>
    </div>

    <div class="tool-workspace">
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: var(--space-6); align-items: start;">

        <div>
          <div class="form-group" style="margin-bottom: var(--space-5);">
            <label class="form-label" for="emi-amount-input">
              <span>Loan Amount</span>
              <span class="form-hint" id="emi-amount-formatted"></span>
            </label>
            <div style="display: flex; align-items: center; gap: var(--space-2);">
              <span style="font-size: var(--text-sm); color: var(--text-muted); font-weight: 600;">₹</span>
              <input type="number" id="emi-amount-input" class="input-text" inputmode="numeric"
                     min="${LIMITS.amount.min}" max="${LIMITS.amount.max}" step="1000" value="${loanAmount}" />
            </div>
            <div class="slider-group">
              <span style="font-size: var(--text-sm); color: var(--text-muted);">₹10k</span>
              <input type="range" id="emi-amount-slider" class="slider-input" aria-label="Loan amount slider"
                     min="${LIMITS.amount.min}" max="${LIMITS.amount.max}" step="5000" value="${loanAmount}" />
              <span style="font-size: var(--text-sm); color: var(--text-muted);">₹1 Cr</span>
            </div>
          </div>

          <div class="form-group" style="margin-bottom: var(--space-5);">
            <label class="form-label" for="emi-rate-input">
              <span>Interest Rate (per year)</span>
              <span class="form-hint">Reducing balance</span>
            </label>
            <div style="display: flex; align-items: center; gap: var(--space-2);">
              <input type="number" id="emi-rate-input" class="input-text" inputmode="decimal"
                     min="${LIMITS.rate.min}" max="${LIMITS.rate.max}" step="0.1" value="${annualRate}" />
              <span style="font-size: var(--text-sm); color: var(--text-muted); font-weight: 600;">%</span>
            </div>
            <div class="slider-group">
              <span style="font-size: var(--text-sm); color: var(--text-muted);">0%</span>
              <input type="range" id="emi-rate-slider" class="slider-input" aria-label="Interest rate slider"
                     min="${LIMITS.rate.min}" max="${LIMITS.rate.max}" step="0.1" value="${annualRate}" />
              <span style="font-size: var(--text-sm); color: var(--text-muted);">30%</span>
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="emi-tenure-input">
              <span>Loan Tenure</span>
              <span class="form-hint" id="emi-tenure-formatted"></span>
            </label>
            <div style="display: flex; align-items: center; gap: var(--space-3); flex-wrap: wrap;">
              <input type="number" id="emi-tenure-input" class="input-text" inputmode="numeric"
                     min="1" max="30" step="1" value="5" style="flex: 1 1 120px; width: auto;" />
              <div class="segmented-control" aria-label="Tenure unit" style="flex: 1 1 160px;">
                <button type="button" class="segmented-btn active" data-tenure-unit="years">Years</button>
                <button type="button" class="segmented-btn" data-tenure-unit="months">Months</button>
              </div>
            </div>
            <div class="slider-group">
              <span style="font-size: var(--text-sm); color: var(--text-muted);" id="emi-tenure-min-label">1 yr</span>
              <input type="range" id="emi-tenure-slider" class="slider-input" aria-label="Loan tenure slider"
                     min="1" max="30" step="1" value="5" />
              <span style="font-size: var(--text-sm); color: var(--text-muted);" id="emi-tenure-max-label">30 yrs</span>
            </div>
          </div>
        </div>

        <div>
          <div class="result-card" style="flex-direction: column; align-items: stretch; text-align: left;">
            <div>
              <div class="stat-label">Monthly EMI</div>
              <div id="emi-result-monthly" style="font-size: var(--text-3xl); font-weight: 700; color: var(--text-main); line-height: 1.2;">—</div>
              <div class="form-hint" id="emi-result-summary"></div>
            </div>

            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: var(--space-4);">
              <div class="result-stat-box">
                <span class="stat-label">Principal Amount</span>
                <span class="stat-value" id="emi-result-principal" style="font-size: var(--text-base);">—</span>
              </div>
              <div class="result-stat-box">
                <span class="stat-label">Total Interest</span>
                <span class="stat-value" id="emi-result-interest" style="font-size: var(--text-base);">—</span>
              </div>
              <div class="result-stat-box">
                <span class="stat-label">Total Payment</span>
                <span class="stat-value" id="emi-result-total" style="font-size: var(--text-base);">—</span>
              </div>
            </div>

            <div>
              <div id="emi-proportion-bar" role="img" aria-label="Principal versus interest proportion"
                   style="display: flex; width: 100%; height: 18px; border-radius: var(--radius-pill); overflow: hidden; border: 1px solid var(--border); background: var(--bg-surface);">
                <div id="emi-bar-principal" style="height: 100%; background: var(--accent); transition: width 200ms ease;"></div>
                <div id="emi-bar-interest" style="height: 100%; background: var(--warning, #f59e0b); transition: width 200ms ease;"></div>
              </div>
              <div style="display: flex; flex-wrap: wrap; gap: var(--space-4); margin-top: var(--space-2); font-size: var(--text-sm); color: var(--text-body);">
                <span style="display: inline-flex; align-items: center; gap: 6px;">
                  <span style="width: 12px; height: 12px; border-radius: 3px; background: var(--accent); display: inline-block;"></span>
                  <span id="emi-legend-principal">Principal</span>
                </span>
                <span style="display: inline-flex; align-items: center; gap: 6px;">
                  <span style="width: 12px; height: 12px; border-radius: 3px; background: var(--warning, #f59e0b); display: inline-block;"></span>
                  <span id="emi-legend-interest">Interest</span>
                </span>
              </div>
            </div>
          </div>
        </div>

      </div>

      <div style="margin-top: var(--space-6);">
        <h2 style="font-size: var(--text-lg); font-weight: 700; color: var(--text-main); margin-bottom: var(--space-3);">Year-wise Repayment Summary</h2>
        <div style="overflow: auto; max-height: 360px; border: 1px solid var(--border); border-radius: var(--radius-md); background: var(--bg-surface);">
          <table style="width: 100%; border-collapse: collapse; min-width: 520px;">
            <thead>
              <tr>
                <th scope="col" style="text-align: left; padding: var(--space-3) var(--space-4); font-size: var(--text-sm); color: var(--text-main); background: var(--bg-surface-subtle); border-bottom: 1px solid var(--border); position: sticky; top: 0;">Year</th>
                <th scope="col" style="text-align: right; padding: var(--space-3) var(--space-4); font-size: var(--text-sm); color: var(--text-main); background: var(--bg-surface-subtle); border-bottom: 1px solid var(--border); position: sticky; top: 0;">Principal Paid</th>
                <th scope="col" style="text-align: right; padding: var(--space-3) var(--space-4); font-size: var(--text-sm); color: var(--text-main); background: var(--bg-surface-subtle); border-bottom: 1px solid var(--border); position: sticky; top: 0;">Interest Paid</th>
                <th scope="col" style="text-align: right; padding: var(--space-3) var(--space-4); font-size: var(--text-sm); color: var(--text-main); background: var(--bg-surface-subtle); border-bottom: 1px solid var(--border); position: sticky; top: 0;">Balance Remaining</th>
              </tr>
            </thead>
            <tbody id="emi-table-body"></tbody>
          </table>
        </div>
        <p class="form-hint" style="margin-top: var(--space-2);">In the early years a larger share of each EMI goes towards interest; the principal share grows as the balance falls.</p>
      </div>
    </div>

    <div class="tool-guide-section">
      <h2 class="tool-guide-title">EMI Calculator — common questions</h2>
      <div class="guide-faq-grid">
        <div class="faq-item">
          <div class="faq-q">How is EMI calculated?</div>
          <div class="faq-a">EMI = P × r × (1 + r)^n / ((1 + r)^n − 1), where P is the loan amount, r is the monthly interest rate (annual rate ÷ 12 ÷ 100) and n is the tenure in months. This is the standard reducing-balance method used by banks.</div>
        </div>
        <div class="faq-item">
          <div class="faq-q">What happens if I prepay part of my loan?</div>
          <div class="faq-a">A prepayment reduces your outstanding principal, so less interest is charged from that point on. You can then either keep the same EMI and finish the loan sooner, or reduce the EMI and keep the same tenure. Check your loan agreement for any prepayment charges before paying.</div>
        </div>
        <div class="faq-item">
          <div class="faq-q">Does a longer tenure reduce my EMI?</div>
          <div class="faq-a">Yes, spreading the loan over more months lowers the monthly EMI, but you pay interest for longer, so the total interest and total payment go up. Compare both figures above before choosing a tenure.</div>
        </div>
        <div class="faq-item">
          <div class="faq-q">Is this the exact EMI my bank will charge?</div>
          <div class="faq-a">This calculator gives an estimate only. Your bank's actual EMI can differ slightly because of processing fees, insurance, the exact disbursement date, floating-rate changes and rounding. Always confirm the final figures in your loan sanction letter.</div>
        </div>
      </div>
    </div>
  `;

  const $ = (sel) => containerEl.querySelector(sel);
  const amountInput = $('#emi-amount-input');
  const amountSlider = $('#emi-amount-slider');
  const rateInput = $('#emi-rate-input');
  const rateSlider = $('#emi-rate-slider');
  const tenureInput = $('#emi-tenure-input');
  const tenureSlider = $('#emi-tenure-slider');

  function tenureDisplayValue() {
    return tenureUnit === 'years' ? tenureMonths / 12 : tenureMonths;
  }

  function syncTenureControls() {
    const isYears = tenureUnit === 'years';
    tenureInput.min = '1';
    tenureInput.max = isYears ? '30' : '360';
    tenureInput.step = isYears ? '0.5' : '1';
    tenureSlider.min = '1';
    tenureSlider.max = isYears ? '30' : '360';
    tenureSlider.step = isYears ? '0.5' : '1';
    $('#emi-tenure-min-label').textContent = isYears ? '1 yr' : '1 mo';
    $('#emi-tenure-max-label').textContent = isYears ? '30 yrs' : '360 mo';
    const display = tenureDisplayValue();
    tenureInput.value = String(Math.round(display * 10) / 10);
    tenureSlider.value = String(clamp(display, 1, isYears ? 30 : 360));
  }

  function calculate() {
    const principal = loanAmount;
    const months = Math.max(1, Math.round(tenureMonths));
    const monthlyRate = annualRate / 12 / 100;

    let emi;
    if (monthlyRate === 0) {
      emi = principal / months;
    } else {
      const factor = Math.pow(1 + monthlyRate, months);
      emi = (principal * monthlyRate * factor) / (factor - 1);
    }

    // Month-by-month amortisation, aggregated into years for the table.
    let balance = principal;
    let totalInterest = 0;
    const yearRows = [];
    for (let month = 1; month <= months; month++) {
      const interestPart = balance * monthlyRate;
      let principalPart = emi - interestPart;
      if (month === months || principalPart > balance) {
        principalPart = balance;
      }
      balance = Math.max(0, balance - principalPart);
      totalInterest += interestPart;

      const yearIndex = Math.floor((month - 1) / 12);
      if (!yearRows[yearIndex]) {
        yearRows[yearIndex] = { year: yearIndex + 1, principalPaid: 0, interestPaid: 0, balance: 0 };
      }
      yearRows[yearIndex].principalPaid += principalPart;
      yearRows[yearIndex].interestPaid += interestPart;
      yearRows[yearIndex].balance = balance;
    }

    const totalPayment = principal + totalInterest;
    return { emi, totalInterest, totalPayment, yearRows, months };
  }

  function render() {
    const { emi, totalInterest, totalPayment, yearRows, months } = calculate();

    $('#emi-amount-formatted').textContent = formatInr(loanAmount);
    const years = Math.floor(months / 12);
    const remMonths = months % 12;
    $('#emi-tenure-formatted').textContent =
      (years ? years + (years === 1 ? ' year' : ' years') : '') +
      (years && remMonths ? ' ' : '') +
      (remMonths ? remMonths + (remMonths === 1 ? ' month' : ' months') : '') +
      ' (' + months + ' EMIs)';

    $('#emi-result-monthly').textContent = formatInr(emi) + ' / month';
    $('#emi-result-summary').textContent =
      formatInr(loanAmount) + ' at ' + annualRate + '% per year for ' + months + ' months';
    $('#emi-result-principal').textContent = formatInr(loanAmount);
    $('#emi-result-interest').textContent = formatInr(totalInterest);
    $('#emi-result-total').textContent = formatInr(totalPayment);

    const principalPct = totalPayment > 0 ? (loanAmount / totalPayment) * 100 : 100;
    const interestPct = 100 - principalPct;
    $('#emi-bar-principal').style.width = principalPct + '%';
    $('#emi-bar-interest').style.width = interestPct + '%';
    $('#emi-proportion-bar').setAttribute(
      'aria-label',
      'Principal ' + principalPct.toFixed(1) + ' percent, interest ' + interestPct.toFixed(1) + ' percent of total payment'
    );
    $('#emi-legend-principal').textContent = 'Principal (' + principalPct.toFixed(1) + '%)';
    $('#emi-legend-interest').textContent = 'Interest (' + interestPct.toFixed(1) + '%)';

    // All cell values are numbers formatted by formatInr — no user text
    // is inserted into the table, so there is nothing to escape here.
    const cellBase = 'padding: var(--space-3) var(--space-4); font-size: var(--text-sm); border-bottom: 1px solid var(--border);';
    $('#emi-table-body').innerHTML = yearRows.map((row) => `
      <tr>
        <td style="${cellBase} text-align: left; color: var(--text-main); font-weight: 600;">Year ${row.year}</td>
        <td style="${cellBase} text-align: right; color: var(--text-body);">${formatInr(row.principalPaid)}</td>
        <td style="${cellBase} text-align: right; color: var(--text-body);">${formatInr(row.interestPaid)}</td>
        <td style="${cellBase} text-align: right; color: var(--text-body);">${formatInr(row.balance)}</td>
      </tr>
    `).join('');
  }

  // ---- Synced slider + number inputs ----
  // While typing, accept any valid number (clamped to the allowed range)
  // without rewriting the field; on blur/change, normalise the field.
  function bindPair(input, slider, limits, get, set) {
    slider.addEventListener('input', () => {
      trackUsageOnce();
      set(clamp(parseFloat(slider.value), limits.min, limits.max));
      input.value = String(get());
      render();
    });
    input.addEventListener('input', () => {
      const value = parseFloat(input.value);
      if (!Number.isFinite(value)) return; // mid-typing: keep last result
      set(clamp(value, limits.min, limits.max));
      slider.value = String(get());
      render();
    });
    input.addEventListener('change', () => {
      const value = parseFloat(input.value);
      if (!Number.isFinite(value)) {
        Toast.info('Please enter a valid number.');
      }
      set(clamp(Number.isFinite(value) ? value : get(), limits.min, limits.max));
      input.value = String(get());
      slider.value = String(get());
      render();
    });
  }

  bindPair(amountInput, amountSlider, LIMITS.amount,
    () => loanAmount,
    (v) => { loanAmount = Math.round(v); });

  bindPair(rateInput, rateSlider, LIMITS.rate,
    () => annualRate,
    (v) => { annualRate = Math.round(v * 10) / 10; });

  // Tenure needs unit conversion, so it is bound separately.
  tenureSlider.addEventListener('input', () => {
    trackUsageOnce();
    const display = parseFloat(tenureSlider.value);
    tenureMonths = clamp(Math.round(tenureUnit === 'years' ? display * 12 : display),
      LIMITS.months.min, LIMITS.months.max);
    tenureInput.value = String(Math.round(tenureDisplayValue() * 10) / 10);
    render();
  });
  tenureInput.addEventListener('input', () => {
    const display = parseFloat(tenureInput.value);
    if (!Number.isFinite(display)) return;
    tenureMonths = clamp(Math.round(tenureUnit === 'years' ? display * 12 : display),
      LIMITS.months.min, LIMITS.months.max);
    tenureSlider.value = String(clamp(tenureDisplayValue(), 1, tenureUnit === 'years' ? 30 : 360));
    render();
  });
  tenureInput.addEventListener('change', () => {
    if (!Number.isFinite(parseFloat(tenureInput.value))) {
      Toast.info('Please enter a valid tenure.');
    }
    syncTenureControls();
    render();
  });

  containerEl.querySelectorAll('[data-tenure-unit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      tenureUnit = btn.dataset.tenureUnit;
      containerEl.querySelectorAll('[data-tenure-unit]').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      syncTenureControls();
      render();
    });
  });

  syncTenureControls();
  render();
}
