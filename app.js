(() => {
  'use strict';

  const STORAGE_KEYS = {
    defaultLocation: 'mymoney_default_csv_location',
    savedCsvText: 'mymoney_cached_csv_text',
    savedCsvName: 'mymoney_cached_csv_name',
    rememberUpload: 'mymoney_remember_upload',
    theme: 'mymoney_theme',
  };

  const DEFAULT_FILENAME = './mymoney export.csv';

  const CATEGORY_MAP = {
    investments: 'Investments',
    Investment: 'Investments',
    '.Family Expenses': 'Family Expenses',
    'yuki Maintainance': 'Yuki Maintenance',
    'jyotirlinga trip': 'Jyotirlinga Trip',
    'account charges': 'Account Charges',
    donations: 'Donations',
    'gift card': 'Gift Card',
    mic: 'Misc (mic)',
  };

  // Fallback sample rows only if neither default location nor cached upload exists
  const SAMPLE_CSV = `TIME,TYPE,AMOUNT,CATEGORY,ACCOUNT,NOTES 
"May 01, 2024 11:39 PM",(-) Expense,70,Food,Credit Card HDFC,Coconut Water
"May 12, 2024 12:08 AM",(-) Expense,3000,Shopping,A UPI,Shoes OFFICE
"May 20, 2024 8:21 AM",(-) Expense,70000,.Family Expenses,A UPI,mummy jwellery
"Dec 10, 2025 10:02 AM",(-) Expense,45630,Home Loan Tokyo Bay,A Savings Acc,home loan emi
"Dec 28, 2025 9:59 AM",(-) Expense,75249,Shopping,Credit Card SCB,ac + chimney
"Oct 19, 2026 5:26 PM",(-) Expense,68574,Shopping,A UPI,neetu phone
"Nov 24, 2026 2:04 PM",(-) Expense,221000,Home,ICICI amazone card,gold mom Joyalukkas
"Dec 10, 2026 10:20 AM",(-) Expense,45630,Home Loan Tokyo Bay,A Savings Acc,home loan
"Dec 20, 2026 9:43 AM",(-) Expense,220860,Home,ICICI amazone card,Joyalukkas part 2 payment`;

  let rawRows = [];
  let allCategories = [];
  let selectedCategories = new Set();
  let charts = {};

  const $ = (id) => document.getElementById(id);

  function fmtINR(n) {
    return '₹' + Math.round(n || 0).toLocaleString('en-IN');
  }

  function normalizeCategory(c) {
    const clean = String(c || 'Uncategorized').trim();
    return CATEGORY_MAP[clean] || clean;
  }

  function parseDateToObj(timeStr) {
    const d = new Date(timeStr);
    if (!isNaN(d.getTime())) return d;
    return null;
  }

  function toYM(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }

  function parseCsvText(csvText, sourceLabel) {
    const parsed = Papa.parse(csvText, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim(),
    });

    const rows = [];
    for (const r of parsed.data) {
      const type = String(r.TYPE || '').trim();
      const amount = parseFloat(r.AMOUNT);
      if (!type.toLowerCase().includes('expense') || isNaN(amount)) continue;
      const dt = parseDateToObj(r.TIME);
      if (!dt) continue;
      rows.push({
        dt,
        ym: toYM(dt),
        dateLabel: dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
        amount,
        rawCategory: String(r.CATEGORY || '').trim(),
        category: normalizeCategory(r.CATEGORY),
        account: String(r.ACCOUNT || '').trim(),
        notes: String(r.NOTES || '').trim(),
      });
    }

    rawRows = rows;
    $('dataSourceBadge').textContent = `${sourceLabel} • ${rows.length} expenses`;

    // Build category list sorted by total spend descending
    const totals = new Map();
    for (const r of rawRows) {
      totals.set(r.category, (totals.get(r.category) || 0) + r.amount);
    }
    allCategories = Array.from(totals.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([cat]) => cat);

    // Default: all categories selected
    selectedCategories = new Set(allCategories);
    renderCategoryCheckboxes(totals);

    // Default date range
    const yms = Array.from(new Set(rawRows.map((r) => r.ym))).sort();
    $('dateFrom').value = yms[0] || '';
    $('dateTo').value = yms[yms.length - 1] || '';

    renderAll();
  }

  function renderCategoryCheckboxes(totalsMap) {
    const container = $('categoryCheckboxes');
    container.innerHTML = '';
    for (const cat of allCategories) {
      const label = document.createElement('label');
      label.className = 'flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer text-xs';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = selectedCategories.has(cat);
      cb.className = 'rounded accent-orange-600 shrink-0';
      cb.addEventListener('change', () => {
        if (cb.checked) selectedCategories.add(cat);
        else selectedCategories.delete(cat);
        updateCategoryCounts();
        renderAll();
      });

      const span = document.createElement('span');
      span.className = 'truncate flex-1';
      span.title = `${cat} (${fmtINR(totalsMap.get(cat) || 0)})`;
      span.textContent = cat;

      label.appendChild(cb);
      label.appendChild(span);
      container.appendChild(label);
    }
    updateCategoryCounts();
  }

  function updateCategoryCounts() {
    $('selectedCatCount').textContent = selectedCategories.size;
    $('totalCatCount').textContent = allCategories.length;
  }

  function getFilteredRows() {
    const from = $('dateFrom').value;
    const to = $('dateTo').value;
    const q = $('searchInput').value.trim().toLowerCase();

    return rawRows.filter((r) => {
      if (!selectedCategories.has(r.category)) return false;
      if (from && r.ym < from) return false;
      if (to && r.ym > to) return false;
      if (q) {
        const hay = `${r.notes} ${r.account} ${r.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function median(arr) {
    if (!arr.length) return 0;
    const s = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  }

  function renderAll() {
    const rows = getFilteredRows();
    const total = rows.reduce((s, r) => s + r.amount, 0);

    const monthlyMap = new Map();
    const catMap = new Map();
    for (const r of rows) {
      monthlyMap.set(r.ym, (monthlyMap.get(r.ym) || 0) + r.amount);
      catMap.set(r.category, (catMap.get(r.category) || 0) + r.amount);
    }

    const months = Array.from(monthlyMap.keys()).sort();
    const monthlyVals = months.map((m) => monthlyMap.get(m));

    // KPIs
    $('kpiTotal').textContent = fmtINR(total);
    $('kpiCount').textContent = `${rows.length.toLocaleString('en-IN')} transactions`;
    $('kpiAvg').textContent = fmtINR(months.length ? total / months.length : 0);
    $('kpiMonths').textContent = `${months.length} active months`;
    $('kpiMedian').textContent = fmtINR(median(monthlyVals));

    if (months.length) {
      let maxVal = -1;
      let maxMonth = '';
      for (const m of months) {
        const v = monthlyMap.get(m);
        if (v > maxVal) { maxVal = v; maxMonth = m; }
      }
      $('kpiMax').textContent = fmtINR(maxVal);
      $('kpiMaxMonth').textContent = maxMonth;
    } else {
      $('kpiMax').textContent = '₹0';
      $('kpiMaxMonth').textContent = '—';
    }

    renderCharts(months, monthlyVals, catMap, rows);
    renderTable(rows);
  }

  function destroyChart(key) {
    if (charts[key]) {
      charts[key].destroy();
      delete charts[key];
    }
  }

  function renderCharts(months, monthlyVals, catMap, rows) {
    const isDark = document.documentElement.classList.contains('dark');
    const tickColor = isDark ? '#cbd5e1' : '#475569';
    const gridColor = isDark ? '#334155' : '#e2e8f0';

    // 1. Monthly Trend + 3-Month Rolling Avg
    destroyChart('monthly');
    const roll3 = monthlyVals.map((_, i) => {
      const slice = monthlyVals.slice(Math.max(0, i - 2), i + 1);
      return slice.reduce((a, b) => a + b, 0) / slice.length;
    });
    charts.monthly = new Chart($('chartMonthly'), {
      type: 'bar',
      data: {
        labels: months,
        datasets: [
          { label: 'Expenditure', data: monthlyVals, backgroundColor: 'rgba(234,88,12,0.82)', borderRadius: 4 },
          { label: '3M Rolling Avg', data: roll3, type: 'line', borderColor: '#2563eb', backgroundColor: '#2563eb', tension: 0.3, pointRadius: 2.5, borderWidth: 2 },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: tickColor } } },
        scales: {
          x: { ticks: { color: tickColor, maxRotation: 45 }, grid: { display: false } },
          y: { ticks: { color: tickColor, callback: (v) => '₹' + Math.round(v / 1000) + 'k' }, grid: { color: gridColor } },
        },
      },
    });

    // 2. Top Categories (Horizontal Bar)
    destroyChart('categories');
    const topCats = Array.from(catMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 10);
    charts.categories = new Chart($('chartCategories'), {
      type: 'bar',
      data: {
        labels: topCats.map(([c]) => c),
        datasets: [{ label: 'Total (₹)', data: topCats.map(([, v]) => v), backgroundColor: '#c2410c', borderRadius: 4 }],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: tickColor, callback: (v) => '₹' + Math.round(v / 1000) + 'k' }, grid: { color: gridColor } },
          y: { ticks: { color: tickColor }, grid: { display: false } },
        },
      },
    });

    // 3. Stacked Mix (Top 5 + Other)
    destroyChart('stacked');
    const top5 = topCats.slice(0, 5).map(([c]) => c);
    const palette = ['#ea580c', '#0284c7', '#16a34a', '#a855f7', '#eab308', '#94a3b8'];
    const grpKeys = [...top5, 'Other'];
    const datasets = grpKeys.map((gk, idx) => ({
      label: gk,
      backgroundColor: palette[idx % palette.length],
      data: months.map((m) =>
        rows
          .filter((r) => r.ym === m && (top5.includes(r.category) ? r.category === gk : gk === 'Other'))
          .reduce((s, r) => s + r.amount, 0)
      ),
    }));
    charts.stacked = new Chart($('chartStacked'), {
      type: 'bar',
      data: { labels: months, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: tickColor, boxWidth: 12 } } },
        scales: {
          x: { stacked: true, ticks: { color: tickColor, maxRotation: 45 }, grid: { display: false } },
          y: { stacked: true, ticks: { color: tickColor, callback: (v) => '₹' + Math.round(v / 1000) + 'k' }, grid: { color: gridColor } },
        },
      },
    });

    // 4. MoM % Change (Recent 18)
    destroyChart('momPct');
    const pctLabels = [];
    const pctVals = [];
    for (let i = 1; i < months.length; i++) {
      const prev = monthlyVals[i - 1];
      const curr = monthlyVals[i];
      if (prev > 0) {
        pctLabels.push(months[i]);
        pctVals.push(Number((((curr - prev) / prev) * 100).toFixed(1)));
      }
    }
    const rLabels = pctLabels.slice(-18);
    const rVals = pctVals.slice(-18);
    charts.momPct = new Chart($('chartMomPct'), {
      type: 'bar',
      data: {
        labels: rLabels,
        datasets: [{
          label: 'MoM %',
          data: rVals,
          backgroundColor: rVals.map((v) => (v >= 0 ? '#dc2626' : '#16a34a')),
          borderRadius: 4,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: tickColor, maxRotation: 45 }, grid: { display: false } },
          y: { ticks: { color: tickColor, callback: (v) => v + '%' }, grid: { color: gridColor } },
        },
      },
    });
  }

  function renderTable(rows) {
    const sortBy = $('sortBy').value;
    const sorted = [...rows].sort((a, b) => {
      if (sortBy === 'date_asc') return a.dt - b.dt;
      if (sortBy === 'amt_desc') return b.amount - a.amount;
      if (sortBy === 'amt_asc') return a.amount - b.amount;
      return b.dt - a.dt;
    });

    $('tableCount').textContent = sorted.length.toLocaleString('en-IN');
    const body = $('txTableBody');
    body.innerHTML = '';

    for (const r of sorted.slice(0, 300)) {
      const tr = document.createElement('tr');
      tr.className = 'hover:bg-slate-50 dark:hover:bg-slate-800/50';
      tr.innerHTML = `
        <td data-label="Date" class="px-4 py-2 whitespace-nowrap text-xs text-slate-600 dark:text-slate-300">${r.dateLabel}</td>
        <td data-label="Category" class="px-4 py-2 whitespace-nowrap"><span class="px-2 py-0.5 rounded-full text-xs bg-orange-100 dark:bg-orange-900/40 text-orange-800 dark:text-orange-200">${r.category}</span></td>
        <td data-label="Account" class="px-4 py-2 whitespace-nowrap text-xs text-slate-600 dark:text-slate-300">${r.account || '—'}</td>
        <td data-label="Notes" class="px-4 py-2 text-xs text-slate-700 dark:text-slate-300 max-w-xs truncate" title="${r.notes.replace(/\r?\n/g, ' ')}">${r.notes || '—'}</td>
        <td data-label="Amount" class="px-4 py-2 whitespace-nowrap text-right font-semibold text-xs">${fmtINR(r.amount)}</td>
      `;
      body.appendChild(tr);
    }
  }

  async function tryAutoLoadDefault(locationUrl) {
    const url = (locationUrl || '').trim();
    if (!url) return false;
    $('locationStatus').textContent = `Trying to load: ${url} ...`;
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      if (!text.trim()) throw new Error('Empty file');
      parseCsvText(text, `Auto-loaded: ${url}`);
      $('locationStatus').textContent = `Loaded successfully from ${url}`;
      return true;
    } catch (err) {
      $('locationStatus').textContent = `Could not auto-load "${url}" (${err.message}).`;
      return false;
    }
  }

  function exportCleanedCsv() {
    const rows = getFilteredRows();
    if (!rows.length) return;
    const header = ['DATE', 'MONTH', 'CATEGORY', 'RAW_CATEGORY', 'ACCOUNT', 'AMOUNT', 'NOTES'];
    const lines = [header.join(',')];
    for (const r of rows) {
      const vals = [r.dateLabel, r.ym, r.category, r.rawCategory, r.account, r.amount, r.notes.replace(/\r?\n/g, ' ')];
      lines.push(vals.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'mymoney_cleaned_expenditure.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function applyTheme(dark) {
    document.documentElement.classList.toggle('dark', dark);
    $('btnTheme').textContent = dark ? '☀️' : '🌙';
    localStorage.setItem(STORAGE_KEYS.theme, dark ? 'dark' : 'light');
  }

  function bindEvents() {
    $('btnTheme').addEventListener('click', () => {
      applyTheme(!document.documentElement.classList.contains('dark'));
      renderAll();
    });

    $('btnToggleCats').addEventListener('click', () => {
      $('categoryFilterPanel').classList.toggle('hidden');
    });

    $('btnCatAll').addEventListener('click', () => {
      selectedCategories = new Set(allCategories);
      $('categoryCheckboxes').querySelectorAll('input[type="checkbox"]').forEach((cb) => (cb.checked = true));
      updateCategoryCounts();
      renderAll();
    });

    $('btnCatNone').addEventListener('click', () => {
      selectedCategories.clear();
      $('categoryCheckboxes').querySelectorAll('input[type="checkbox"]').forEach((cb) => (cb.checked = false));
      updateCategoryCounts();
      renderAll();
    });

    $('btnResetFilters').addEventListener('click', () => {
      const yms = Array.from(new Set(rawRows.map((r) => r.ym))).sort();
      $('dateFrom').value = yms[0] || '';
      $('dateTo').value = yms[yms.length - 1] || '';
      $('searchInput').value = '';
      selectedCategories = new Set(allCategories);
      $('categoryCheckboxes').querySelectorAll('input[type="checkbox"]').forEach((cb) => (cb.checked = true));
      updateCategoryCounts();
      renderAll();
    });

    ['dateFrom', 'dateTo', 'searchInput', 'sortBy'].forEach((id) => {
      $(id).addEventListener('input', renderAll);
      $(id).addEventListener('change', renderAll);
    });

    $('csvFileInput').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || '');
        if ($('rememberUploadToggle').checked) {
          try {
            localStorage.setItem(STORAGE_KEYS.savedCsvText, text);
            localStorage.setItem(STORAGE_KEYS.savedCsvName, file.name);
          } catch (_) {
            // ignore quota errors
          }
        }
        parseCsvText(text, `Uploaded: ${file.name}`);
      };
      reader.readAsText(file);
    });

    $('btnSourceSettings').addEventListener('click', () => {
      $('sourceSettingsPanel').classList.toggle('hidden');
    });
    $('btnCloseSourceSettings').addEventListener('click', () => {
      $('sourceSettingsPanel').classList.add('hidden');
    });

    $('btnSaveLocation').addEventListener('click', async () => {
      const val = $('defaultLocationInput').value.trim() || DEFAULT_FILENAME;
      localStorage.setItem(STORAGE_KEYS.defaultLocation, val);
      await tryAutoLoadDefault(val);
    });

    $('btnResetLocation').addEventListener('click', () => {
      localStorage.setItem(STORAGE_KEYS.defaultLocation, DEFAULT_FILENAME);
      $('defaultLocationInput').value = DEFAULT_FILENAME;
      $('locationStatus').textContent = `Reset to default: ${DEFAULT_FILENAME}`;
    });

    $('rememberUploadToggle').addEventListener('change', (e) => {
      localStorage.setItem(STORAGE_KEYS.rememberUpload, e.target.checked ? '1' : '0');
    });

    $('btnExportClean').addEventListener('click', exportCleanedCsv);
  }

  async function init() {
    applyTheme(localStorage.getItem(STORAGE_KEYS.theme) === 'dark');
    bindEvents();

    const savedLoc = localStorage.getItem(STORAGE_KEYS.defaultLocation) || DEFAULT_FILENAME;
    $('defaultLocationInput').value = savedLoc;

    const rememberPref = localStorage.getItem(STORAGE_KEYS.rememberUpload);
    $('rememberUploadToggle').checked = rememberPref !== '0';

    // 1. Try default file location first
    const loadedFromUrl = await tryAutoLoadDefault(savedLoc);
    if (loadedFromUrl) return;

    // 2. Fallback to last uploaded CSV cached in browser
    const cachedText = localStorage.getItem(STORAGE_KEYS.savedCsvText);
    const cachedName = localStorage.getItem(STORAGE_KEYS.savedCsvName) || 'cached.csv';
    if (cachedText && $('rememberUploadToggle').checked) {
      parseCsvText(cachedText, `Saved local copy: ${cachedName}`);
      return;
    }

    // 3. Final fallback to built-in sample data
    parseCsvText(SAMPLE_CSV, 'Sample data (upload CSV or set Default Location)');
  }

  window.addEventListener('DOMContentLoaded', init);
})();
