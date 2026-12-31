import { INITIAL_ITEMS } from "./data.js";

const STORAGE_KEY = "spesa_a4_state_v13";

const DEFAULT_SETTINGS = {
  minFont: 5.5,
  maxFont: 10.5,
  splitFont: 7.5,
  colSwitchFont: 7.0,
  rowGap: 0.8,
  boxPadding: 2,
  boxGap: 3,
  markerMode: "●",
  markerCustom: "•",
  colorFamily: "#111827",
  colorGrandparents: "#b91c1c",
  autoSplitRatio: true,
  autoColumnsFamily: true
};

const VALID_SORTS = new Set(["aisle_desc", "aisle_asc", "alpha", "selected"]);

function escapeHTML(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function normalizeAisle(aisle) {
  const raw = String(aisle ?? "0").trim().toUpperCase();
  if (raw === "CÀSA" || raw === "CASA") return "CÀSA";
  const n = parseInt(raw, 10);
  return Number.isFinite(n) ? String(Math.max(0, n)) : "0";
}

function cloneItems(items) {
  return (Array.isArray(items) ? items : []).map((it, idx) => ({
    id: it.id || `item-${idx}`,
    section: it.section === "grandparents" ? "grandparents" : "family",
    aisle: normalizeAisle(it.aisle),
    name: String(it.name ?? "").trim(),
    qty: Number(it.qty) || 0,
    bold: Boolean(it.bold)
  }));
}

function loadState() {
  const fallbackItems = cloneItems(INITIAL_ITEMS);
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        items: fallbackItems,
        settings: { ...DEFAULT_SETTINGS },
        sort: "aisle_desc",
        activeSection: "family",
        presets: [],
        previousList: null
      };
    }
    const parsed = JSON.parse(raw);
    const savedItems = cloneItems(parsed.items);
    return {
      items: savedItems.length > 0 ? savedItems : fallbackItems,
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
      sort: VALID_SORTS.has(parsed.sort) ? parsed.sort : "aisle_desc",
      activeSection: parsed.activeSection === "grandparents" ? "grandparents" : "family",
      presets: Array.isArray(parsed.presets) ? parsed.presets : [],
      previousList: Array.isArray(parsed.previousList) ? parsed.previousList : null
    };
  } catch {
    return {
      items: fallbackItems,
      settings: { ...DEFAULT_SETTINGS },
      sort: "aisle_desc",
      activeSection: "family",
      presets: [],
      previousList: null
    };
  }
}

let state = loadState();
let activeSection = state.activeSection;
let isExportingPdf = false;
let currentSheetFontPt = DEFAULT_SETTINGS.maxFont;
let currentSheetRatio = "1fr 1fr";
let currentFamilyCols = 1;
let currentFamilySubcols = [];

function saveState() {
  try {
    state.activeSection = activeSection;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {}
}

function snapshotCurrentList() {
  state.previousList = state.items.map(i => ({ id: i.id, qty: i.qty }));
}

const els = {
  tabFamily: document.getElementById("tabFamily"),
  tabGrandparents: document.getElementById("tabGrandparents"),
  tabPrint: document.getElementById("tabPrint"),
  tabPresets: document.getElementById("tabPresets"),
  viewCatalog: document.getElementById("viewCatalog"),
  viewPrint: document.getElementById("viewPrint"),
  viewPresets: document.getElementById("viewPresets"),
  searchInput: document.getElementById("searchInput"),
  sortSelect: document.getElementById("sortSelect"),
  btnRestorePrevious: document.getElementById("btnRestorePrevious"),
  btnResetSection: document.getElementById("btnResetSection"),
  addProductForm: document.getElementById("addProductForm"),
  productList: document.getElementById("productList"),
  summaryCounts: document.getElementById("summaryCounts"),
  btnToggleSettings: document.getElementById("btnToggleSettings"),
  settingsPopover: document.getElementById("settingsPopover"),
  minFontInput: document.getElementById("minFontInput"),
  maxFontInput: document.getElementById("maxFontInput"),
  splitFontInput: document.getElementById("splitFontInput"),
  colSwitchFontInput: document.getElementById("colSwitchFontInput"),
  rowGapInput: document.getElementById("rowGapInput"),
  boxPaddingInput: document.getElementById("boxPaddingInput"),
  boxGapInput: document.getElementById("boxGapInput"),
  markerSelect: document.getElementById("markerSelect"),
  markerCustomInput: document.getElementById("markerCustomInput"),
  colorFamily: document.getElementById("colorFamily"),
  colorGrandparents: document.getElementById("colorGrandparents"),
  autoSplitRatio: document.getElementById("autoSplitRatio"),
  autoColumnsFamily: document.getElementById("autoColumnsFamily"),
  btnManageBold: document.getElementById("btnManageBold"),
  boldManager: document.getElementById("boldManager"),
  btnCloseBoldManager: document.getElementById("btnCloseBoldManager"),
  boldManagerList: document.getElementById("boldManagerList"),
  btnAutoFit: document.getElementById("btnAutoFit"),
  btnPrint: document.getElementById("btnPrint"),
  a4Sheet: document.getElementById("a4Sheet"),
  colFamily: document.getElementById("colFamily"),
  colGrandparents: document.getElementById("colGrandparents"),
  fitStatus: document.getElementById("fitStatus"),
  savePresetForm: document.getElementById("savePresetForm"),
  presetNameInput: document.getElementById("presetNameInput"),
  presetScopeSelect: document.getElementById("presetScopeSelect"),
  presetList: document.getElementById("presetList")
};

function aisleRank(aisle) {
  const s = String(aisle).toUpperCase();
  if (s === "CÀSA" || s === "CASA") return -1;
  const n = parseInt(s, 10);
  return Number.isFinite(n) ? n : -2;
}

function getActiveMarker() {
  if (state.settings.markerMode === "custom") {
    return String(state.settings.markerCustom || "").trim() || "•";
  }
  return state.settings.markerMode || "●";
}

function hexToRgb(hex) {
  const clean = String(hex || "#111827").replace("#", "");
  const full = clean.length === 3 ? clean.split("").map(c => c + c).join("") : clean;
  const num = parseInt(full, 16);
  if (!Number.isFinite(num)) return [17, 24, 39];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function pdfSafeText(str) {
  return String(str ?? "")
    .normalize("NFC")
    .replaceAll("●", "*")
    .replaceAll("○", "o")
    .replaceAll("▸", ">")
    .replaceAll("▪", "-")
    .replaceAll("☐", "[ ]")
    .replaceAll("–", "-");
}

function syncSettingsInputs() {
  const s = state.settings;
  document.documentElement.style.setProperty("--row-gap-sheet", `${s.rowGap}mm`);
  document.documentElement.style.setProperty("--box-padding", `${s.boxPadding}mm`);
  document.documentElement.style.setProperty("--box-gap", `${s.boxGap}mm`);
  document.documentElement.style.setProperty("--color-family", s.colorFamily);
  document.documentElement.style.setProperty("--color-grandparents", s.colorGrandparents);

  els.colorFamily.value = s.colorFamily;
  els.colorGrandparents.value = s.colorGrandparents;
  els.minFontInput.value = s.minFont;
  els.maxFontInput.value = s.maxFont;
  els.splitFontInput.value = s.splitFont;
  els.colSwitchFontInput.value = s.colSwitchFont;
  els.rowGapInput.value = s.rowGap;
  els.boxPaddingInput.value = s.boxPadding;
  els.boxGapInput.value = s.boxGap;
  els.markerSelect.value = s.markerMode;
  els.markerCustomInput.value = s.markerCustom;
  els.markerCustomInput.classList.toggle("hidden", s.markerMode !== "custom");
  els.autoSplitRatio.checked = Boolean(s.autoSplitRatio);
  els.autoColumnsFamily.checked = Boolean(s.autoColumnsFamily);
  els.sortSelect.value = VALID_SORTS.has(state.sort) ? state.sort : "aisle_desc";
  els.btnRestorePrevious.disabled = !state.previousList;
}

function updateSummary() {
  const fam = state.items.filter(i => i.section === "family" && i.qty > 0).length;
  const non = state.items.filter(i => i.section === "grandparents" && i.qty > 0).length;
  els.summaryCounts.textContent = `${fam + non} selezionati (Famiglia: ${fam}, Nonni: ${non})`;
}

function setView(mode) {
  els.tabFamily.classList.toggle("active", mode === "family");
  els.tabGrandparents.classList.toggle("active", mode === "grandparents");
  els.tabPrint.classList.toggle("active", mode === "print");
  els.tabPresets.classList.toggle("active", mode === "presets");
  els.settingsPopover.classList.add("hidden");
  els.boldManager.classList.add("hidden");

  els.viewCatalog.classList.add("hidden");
  els.viewPrint.classList.add("hidden");
  els.viewPresets.classList.add("hidden");

  if (mode === "print") {
    els.viewPrint.classList.remove("hidden");
    requestAnimationFrame(() => fitSheetToOnePage());
  } else if (mode === "presets") {
    els.viewPresets.classList.remove("hidden");
    renderPresets();
  } else {
    activeSection = mode;
    saveState();
    els.viewCatalog.classList.remove("hidden");
    renderList();
  }
}

function renderList() {
  const q = els.searchInput.value.trim().toLowerCase();
  const sort = state.sort;

  const list = state.items
    .filter(item => item.section === activeSection)
    .filter(item => !q || item.name.toLowerCase().includes(q) || String(item.aisle).toLowerCase().includes(q))
    .sort((a, b) => {
      if (sort === "alpha") return a.name.localeCompare(b.name, "it");
      if (sort === "aisle_asc") return aisleRank(a.aisle) - aisleRank(b.aisle) || a.name.localeCompare(b.name, "it");
      if (sort === "selected") return (b.qty > 0) - (a.qty > 0) || aisleRank(b.aisle) - aisleRank(a.aisle);
      return aisleRank(b.aisle) - aisleRank(a.aisle) || a.name.localeCompare(b.name, "it");
    });

  els.productList.innerHTML = "";
  if (list.length === 0) {
    els.productList.innerHTML = `<div class="prod-row"><span>Nessun prodotto in questa sezione.</span></div>`;
    return;
  }

  for (const item of list) {
    const row = document.createElement("div");
    row.className = `prod-row ${item.qty > 0 ? "selected" : ""}`;

    const isExtremeWord = !/\s/.test(item.name) && item.name.length > 28;
    const main = document.createElement("div");
    main.className = "prod-main";
    main.innerHTML = `
      <span class="aisle-tag">C.${escapeHTML(item.aisle)}</span>
      <span class="prod-name ${item.bold ? "is-bold" : ""} ${isExtremeWord ? "force-wrap" : ""}">${escapeHTML(item.name)}</span>
    `;
    main.addEventListener("click", () => {
      item.qty = item.qty > 0 ? 0 : 1;
      saveState();
      renderList();
      updateSummary();
    });

    const actions = document.createElement("div");
    actions.className = "actions-row";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "secondary icon-btn";
    editBtn.title = "Rinomina (solo qui)";
    editBtn.textContent = "✎";
    editBtn.addEventListener("click", () => {
      const nextName = prompt("Nuovo nome (solo in questa sezione):", item.name);
      if (!nextName || !nextName.trim()) return;
      item.name = nextName.trim().toUpperCase();
      saveState();
      renderList();
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "danger icon-btn";
    delBtn.title = "Elimina prodotto";
    delBtn.textContent = "🗑";
    delBtn.addEventListener("click", () => {
      if (!confirm(`Eliminare "${item.name}" da questa sezione?`)) return;
      state.items = state.items.filter(i => i.id !== item.id);
      saveState();
      renderList();
      updateSummary();
    });

    const qtyBox = document.createElement("div");
    qtyBox.className = "qty-box";
    const minus = document.createElement("button");
    minus.type = "button";
    minus.textContent = "-";
    const input = document.createElement("input");
    input.type = "number";
    input.min = "0";
    input.value = String(item.qty);
    const plus = document.createElement("button");
    plus.type = "button";
    plus.textContent = "+";

    minus.addEventListener("click", () => { item.qty = Math.max(0, item.qty - 1); saveState(); renderList(); updateSummary(); });
    plus.addEventListener("click", () => { item.qty = (item.qty || 0) + 1; saveState(); renderList(); updateSummary(); });
    input.addEventListener("change", () => { item.qty = Math.max(0, parseInt(input.value, 10) || 0); saveState(); renderList(); updateSummary(); });

    qtyBox.append(minus, input, plus);
    actions.append(editBtn, delBtn, qtyBox);
    row.append(main, actions);
    els.productList.appendChild(row);
  }
}

function renderBoldManager() {
  els.boldManagerList.innerHTML = "";
  const sorted = [...state.items].sort((a, b) =>
    a.section.localeCompare(b.section) || aisleRank(b.aisle) - aisleRank(a.aisle) || a.name.localeCompare(b.name, "it")
  );
  for (const item of sorted) {
    const label = document.createElement("label");
    label.className = "check-inline";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = Boolean(item.bold);
    cb.addEventListener("change", () => {
      item.bold = cb.checked;
      saveState();
      renderList();
      fitSheetToOnePage();
    });
    const secTag = item.section === "grandparents" ? "N" : "F";
    label.append(cb, document.createTextNode(`[${secTag} C.${item.aisle}] ${item.name}`));
    els.boldManagerList.appendChild(label);
  }
}

function groupSectionByAisle(sectionKey) {
  const selected = state.items.filter(i => i.section === sectionKey && i.qty > 0);
  const groups = new Map();
  for (const item of selected) {
    const key = normalizeAisle(item.aisle);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return [...groups.keys()]
    .sort((a, b) => aisleRank(b) - aisleRank(a))
    .map(aisle => ({
      aisle,
      items: groups.get(aisle).sort((a, b) => a.name.localeCompare(b.name, "it"))
    }));
}

function splitGroupsIntoBalancedSubcols(groups, numCols) {
  if (numCols <= 1 || groups.length <= 1) return [groups];
  const cols = Array.from({ length: numCols }, () => ({ groups: [], weight: 0 }));
  for (const g of groups) {
    const weight = 2 + g.items.length;
    cols.sort((a, b) => a.weight - b.weight);
    cols[0].groups.push(g);
    cols[0].weight += weight;
  }
  return cols.map(c => c.groups);
}

function renderGroupsHTML(groups, marker) {
  if (!groups.length) return "";
  let html = "";
  for (const g of groups) {
    html += `<div class="aisle-block"><div class="aisle-title">CORSIA ${escapeHTML(g.aisle)}</div>`;
    for (const it of g.items) {
      const qtyInline = it.qty > 1 ? ` <strong class="item-qty-inline">(${it.qty})</strong>` : "";
      const isExtremeWord = !/\s/.test(it.name) && it.name.length > 28;
      html += `
        <div class="item-line">
          <span class="item-marker" aria-hidden="true">${marker}</span>
          <span class="item-name ${it.bold ? "is-bold" : ""} ${isExtremeWord ? "force-wrap" : ""}">${escapeHTML(it.name)}${qtyInline}</span>
        </div>
      `;
    }
    html += `</div>`;
  }
  return html;
}

function buildSectionHTML(sectionKey, title, subcols) {
  const marker = escapeHTML(getActiveMarker());
  const totalCount = subcols.reduce((sum, list) => sum + list.reduce((s, g) => s + g.items.length, 0), 0);
  let html = `<div class="sheet-col-title">${escapeHTML(title)} (${totalCount})</div>`;
  if (!totalCount) {
    html += `<div style="opacity:0.55;font-style:italic;text-align:center;margin-top:4mm;">Nessun prodotto</div>`;
    return html;
  }
  if (subcols.length === 1) {
    html += renderGroupsHTML(subcols[0], marker);
    return html;
  }
  html += `<div class="family-columns">`;
  for (const list of subcols) {
    html += `<div class="family-subcol">${renderGroupsHTML(list, marker)}</div>`;
  }
  html += `</div>`;
  return html;
}

function fitSheetToOnePage() {
  const s = state.settings;
  const minFs = Math.max(4, Number(s.minFont) || 5.5);
  const maxFs = Math.max(minFs, Number(s.maxFont) || 10.5);
  const splitFs = Math.max(minFs, Math.min(maxFs, Number(s.splitFont) || 7.5));
  const colSwitchFs = Math.max(minFs, Math.min(maxFs, Number(s.colSwitchFont) || 7.0));

  const famGroups = groupSectionByAisle("family");
  const nonGroups = groupSectionByAisle("grandparents");
  const famCount = famGroups.reduce((acc, g) => acc + g.items.length, 0);
  const nonCount = nonGroups.reduce((acc, g) => acc + g.items.length, 0);
  const totalSelected = famCount + nonCount;

  const targetHeightPx = (297 - 12) * 3.7795;

  const solveFont = (ratio, famCols) => {
    const famSubcols = splitGroupsIntoBalancedSubcols(famGroups, famCols);
    const nonSubcols = [nonGroups];

    els.a4Sheet.style.setProperty("--sheet-cols", ratio);
    els.a4Sheet.style.setProperty("--family-cols", String(famCols));
    els.colFamily.innerHTML = buildSectionHTML("family", "Famiglia", famSubcols);
    els.colGrandparents.innerHTML = buildSectionHTML("grandparents", "Nonni", nonSubcols);

    let low = minFs;
    let high = maxFs;
    let best = minFs;
    for (let i = 0; i < 14; i++) {
      const mid = (low + high) / 2;
      els.a4Sheet.style.setProperty("--font-size-sheet", `${mid.toFixed(2)}pt`);
      const maxH = Math.max(els.colFamily.scrollHeight, els.colGrandparents.scrollHeight);
      if (maxH <= targetHeightPx) {
        best = mid;
        low = mid;
      } else {
        high = mid;
      }
    }
    els.a4Sheet.style.setProperty("--font-size-sheet", `${best.toFixed(2)}pt`);
    const finalH = Math.max(els.colFamily.scrollHeight, els.colGrandparents.scrollHeight);
    return { fs: best, overflows: finalH > targetHeightPx + 2, famSubcols };
  };

  let ratio = "1fr 1fr";
  let ratioLabel = "50/50";
  let famCols = 1;
  let result = solveFont(ratio, famCols);

  if (s.autoSplitRatio && result.fs < splitFs && famCount > nonCount) {
    ratio = "2fr 1fr";
    ratioLabel = "2/3-1/3";
    result = solveFont(ratio, famCols);
  }

  if (s.autoColumnsFamily && famCount >= 6 && (result.fs < colSwitchFs || result.overflows)) {
    ratio = "2fr 1fr";
    ratioLabel = "2/3-1/3";
    famCols = 2;
    result = solveFont(ratio, famCols);
  }

  currentSheetFontPt = Number(result.fs.toFixed(2));
  currentSheetRatio = ratio;
  currentFamilyCols = famCols;
  currentFamilySubcols = result.famSubcols;

  els.fitStatus.classList.toggle("warn", result.overflows);
  els.fitStatus.textContent = result.overflows
    ? `Attenzione: ${totalSelected} prodotti superano 1 A4 anche a ${currentSheetFontPt}pt (il PDF userà più pagine).`
    : `Tutti i ${totalSelected} prodotti su 1 A4 · ${currentSheetFontPt}pt · Riquadri ${ratioLabel} · Famiglia ${famCols} col.`;
}

function drawGroupListPdf(doc, groups, x, curY, width, maxY, colorRgb, fontPt, markerChar, titlePrefix) {
  const [r, g, b] = colorRgb;
  const lineH = fontPt * 0.46 + (Number(state.settings.rowGap) || 0) * 0.65;
  const safeMarker = pdfSafeText(markerChar);

  for (const grp of groups) {
    if (curY + lineH * 2.2 > maxY) {
      doc.addPage();
      curY = 10;
      doc.setDrawColor(180, 185, 195);
      doc.rect(x, curY, width, maxY - 10);
      curY += 5;
      doc.setTextColor(r, g, b);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(Math.max(7.5, fontPt + 0.8));
      doc.text(pdfSafeText(`${titlePrefix} (segue)`), x + width / 2, curY, { align: "center" });
      curY += 4;
    }

    doc.setTextColor(r, g, b);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(Math.max(6.5, fontPt + 0.2));
    doc.text(pdfSafeText(`CORSIA ${grp.aisle}`), x + width / 2, curY, { align: "center" });
    curY += 1.2;
    doc.line(x + 2, curY, x + width - 2, curY);
    curY += lineH * 0.85;

    for (const item of grp.items) {
      if (curY > maxY - 2) {
        doc.addPage();
        curY = 12;
      }
      const maxTextW = Math.max(10, width - 7);
      const label = item.qty > 1 ? `${item.name} (${item.qty})` : item.name;

      doc.setFont("helvetica", item.bold ? "bold" : "normal");
      doc.setFontSize(fontPt);
      doc.text(safeMarker, x + 1.8, curY);

      const lines = doc.splitTextToSize(pdfSafeText(label), maxTextW);
      if (item.qty > 1 && lines.length > 0) {
        const lastIdx = lines.length - 1;
        const suffix = `(${item.qty})`;
        const basePart = lines[lastIdx].endsWith(suffix)
          ? lines[lastIdx].slice(0, -suffix.length)
          : lines[lastIdx];
        if (lastIdx > 0) {
          doc.text(lines.slice(0, lastIdx), x + 5, curY);
        }
        const yLast = curY + lastIdx * lineH;
        doc.setFont("helvetica", item.bold ? "bold" : "normal");
        doc.text(basePart, x + 5, yLast);
        const baseW = doc.getTextWidth(basePart);
        doc.setFont("helvetica", "bold");
        doc.text(suffix, x + 5 + baseW, yLast);
      } else {
        doc.text(lines, x + 5, curY);
      }
      curY += lines.length * lineH;
    }
    curY += 2.2;
  }
  return curY;
}

function drawColumnPdf(doc, title, subcols, x, y, width, maxY, colorRgb, fontPt, markerChar) {
  const [r, g, b] = colorRgb;
  const totalCount = subcols.reduce((sum, list) => sum + list.reduce((s, grp) => s + grp.items.length, 0), 0);

  doc.setDrawColor(180, 185, 195);
  doc.setLineWidth(0.25);
  doc.rect(x, y, width, maxY - y);

  let curY = y + 4.5;
  doc.setTextColor(r, g, b);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(Math.max(7.5, fontPt + 0.8));
  doc.text(pdfSafeText(`${title} (${totalCount})`), x + width / 2, curY, { align: "center" });
  curY += 1.5;
  doc.setDrawColor(r, g, b);
  doc.line(x + 2, curY, x + width - 2, curY);
  curY += 3.5;

  if (!totalCount) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(fontPt);
    doc.text("Nessun prodotto", x + width / 2, curY + 2, { align: "center" });
    return;
  }

  const colCount = subcols.length;
  const subGap = 2.2;
  const subW = (width - 4 - subGap * (colCount - 1)) / colCount;

  for (let i = 0; i < colCount; i++) {
    const subX = x + 2 + i * (subW + subGap);
    drawGroupListPdf(doc, subcols[i], subX, curY, subW, maxY, colorRgb, fontPt, markerChar, title);
  }
}

async function exportSheetToSinglePagePdf() {
  if (isExportingPdf) return;
  isExportingPdf = true;
  const prevLabel = els.btnPrint.textContent;
  els.btnPrint.disabled = true;
  els.btnPrint.textContent = "Genero PDF...";

  try {
    snapshotCurrentList();
    saveState();
    syncSettingsInputs();
    fitSheetToOnePage();

    const jsPDFCtor = window.jspdf?.jsPDF;
    if (!jsPDFCtor) {
      window.print();
      return;
    }

    const doc = new jsPDFCtor({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
    const pageW = 210;
    const margin = 6;
    const gap = Math.max(2, Number(state.settings.boxGap) || 3);
    const usableW = pageW - margin * 2 - gap;
    const famW = currentSheetRatio === "2fr 1fr" ? usableW * (2 / 3) : usableW / 2;
    const nonW = usableW - famW;
    const maxY = 291;

    const famSubcols = currentFamilySubcols.length
      ? currentFamilySubcols
      : splitGroupsIntoBalancedSubcols(groupSectionByAisle("family"), currentFamilyCols);
    const nonSubcols = [groupSectionByAisle("grandparents")];

    drawColumnPdf(
      doc,
      "FAMIGLIA",
      famSubcols,
      margin,
      margin,
      famW,
      maxY,
      hexToRgb(state.settings.colorFamily),
      currentSheetFontPt,
      getActiveMarker()
    );

    drawColumnPdf(
      doc,
      "NONNI",
      nonSubcols,
      margin + famW + gap,
      margin,
      nonW,
      maxY,
      hexToRgb(state.settings.colorGrandparents),
      currentSheetFontPt,
      getActiveMarker()
    );

    const stamp = new Date().toISOString().slice(0, 10);
    doc.save(`lista-spesa-a4-${stamp}.pdf`);
  } catch (err) {
    console.error("Errore export PDF:", err);
    window.print();
  } finally {
    els.btnPrint.disabled = false;
    els.btnPrint.textContent = prevLabel;
    isExportingPdf = false;
  }
}

function renderPresets() {
  els.presetList.innerHTML = "";
  if (!state.presets.length) {
    els.presetList.innerHTML = `<div class="preset-card"><span>Nessun preset salvato ancora.</span></div>`;
    return;
  }

  for (const preset of state.presets) {
    const card = document.createElement("div");
    card.className = "preset-card";
    card.innerHTML = `
      <div>
        <strong>${escapeHTML(preset.name)}</strong>
        <div class="preset-meta">Ambito: ${preset.scope} · ${preset.entries.length} prodotti</div>
      </div>
    `;

    const btns = document.createElement("div");
    btns.className = "actions-row";

    const applyBtn = document.createElement("button");
    applyBtn.type = "button";
    applyBtn.textContent = "Applica alla lista";
    applyBtn.addEventListener("click", () => {
      snapshotCurrentList();
      if (preset.scope === "both") {
        state.items.forEach(i => { i.qty = 0; });
      } else {
        state.items.forEach(i => { if (i.section === preset.scope) i.qty = 0; });
      }
      for (const entry of preset.entries) {
        const target = state.items.find(i => i.id === entry.id);
        if (target) target.qty = Math.max(1, Number(entry.qty) || 1);
      }
      saveState();
      syncSettingsInputs();
      updateSummary();
      alert(`Preset "${preset.name}" applicato.`);
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "danger";
    delBtn.textContent = "Elimina";
    delBtn.addEventListener("click", () => {
      state.presets = state.presets.filter(p => p.id !== preset.id);
      saveState();
      renderPresets();
    });

    btns.append(applyBtn, delBtn);
    card.appendChild(btns);
    els.presetList.appendChild(card);
  }
}

// Eventi
els.tabFamily.addEventListener("click", () => setView("family"));
els.tabGrandparents.addEventListener("click", () => setView("grandparents"));
els.tabPrint.addEventListener("click", () => setView("print"));
els.tabPresets.addEventListener("click", () => setView("presets"));

els.searchInput.addEventListener("input", renderList);
els.sortSelect.addEventListener("change", () => {
  state.sort = VALID_SORTS.has(els.sortSelect.value) ? els.sortSelect.value : "aisle_desc";
  saveState();
  renderList();
});

els.btnRestorePrevious.addEventListener("click", () => {
  if (!state.previousList) return;
  const map = new Map(state.previousList.map(x => [x.id, x.qty]));
  state.items.forEach(i => { i.qty = Number(map.get(i.id)) || 0; });
  saveState();
  renderList();
  updateSummary();
});

els.btnResetSection.addEventListener("click", () => {
  const label = activeSection === "family" ? "Famiglia" : "Nonni";
  if (!confirm(`Azzerare tutte le quantità di ${label}? (Il grassetto resta salvato)`)) return;
  snapshotCurrentList();
  state.items.forEach(i => { if (i.section === activeSection) i.qty = 0; });
  saveState();
  syncSettingsInputs();
  renderList();
  updateSummary();
});

els.addProductForm.addEventListener("submit", e => {
  e.preventDefault();
  const name = document.getElementById("newName").value.trim().toUpperCase();
  const aisle = normalizeAisle(document.getElementById("newAisle").value);
  const qty = Math.max(1, parseInt(document.getElementById("newQty").value, 10) || 1);
  const bold = document.getElementById("newBold").checked;
  if (!name) return;

  state.items.push({
    id: `custom-${activeSection}-${Date.now()}`,
    section: activeSection,
    aisle,
    name,
    qty,
    bold
  });
  saveState();
  e.target.reset();
  document.getElementById("newAisle").value = "4";
  document.getElementById("newQty").value = "1";
  renderList();
  updateSummary();
});

els.btnToggleSettings.addEventListener("click", () => {
  const open = els.settingsPopover.classList.toggle("hidden");
  els.btnToggleSettings.setAttribute("aria-expanded", String(!open));
});

els.btnManageBold.addEventListener("click", () => {
  els.settingsPopover.classList.add("hidden");
  els.boldManager.classList.remove("hidden");
  renderBoldManager();
});

els.btnCloseBoldManager.addEventListener("click", () => {
  els.boldManager.classList.add("hidden");
});

const onSettingsChange = () => {
  state.settings.minFont = Number(els.minFontInput.value) || 5.5;
  state.settings.maxFont = Number(els.maxFontInput.value) || 10.5;
  state.settings.splitFont = Number(els.splitFontInput.value) || 7.5;
  state.settings.colSwitchFont = Number(els.colSwitchFontInput.value) || 7.0;
  state.settings.rowGap = Math.max(0, Number(els.rowGapInput.value) || 0);
  state.settings.boxPadding = Math.max(0, Number(els.boxPaddingInput.value) || 0);
  state.settings.boxGap = Math.max(0, Number(els.boxGapInput.value) || 0);
  state.settings.markerMode = els.markerSelect.value;
  state.settings.markerCustom = els.markerCustomInput.value;
  state.settings.colorFamily = els.colorFamily.value;
  state.settings.colorGrandparents = els.colorGrandparents.value;
  state.settings.autoSplitRatio = els.autoSplitRatio.checked;
  state.settings.autoColumnsFamily = els.autoColumnsFamily.checked;
  saveState();
  syncSettingsInputs();
  fitSheetToOnePage();
};

[
  els.minFontInput,
  els.maxFontInput,
  els.splitFontInput,
  els.colSwitchFontInput,
  els.rowGapInput,
  els.boxPaddingInput,
  els.boxGapInput,
  els.markerSelect,
  els.markerCustomInput,
  els.colorFamily,
  els.colorGrandparents,
  els.autoSplitRatio,
  els.autoColumnsFamily
].forEach(el => {
  el.addEventListener("input", onSettingsChange);
  el.addEventListener("change", onSettingsChange);
});

els.btnAutoFit.addEventListener("click", fitSheetToOnePage);
els.btnPrint.addEventListener("click", exportSheetToSinglePagePdf);

els.savePresetForm.addEventListener("submit", e => {
  e.preventDefault();
  const name = els.presetNameInput.value.trim();
  const scope = els.presetScopeSelect.value;
  if (!name) return;

  const entries = state.items
    .filter(i => i.qty > 0 && (scope === "both" || i.section === scope))
    .map(i => ({ id: i.id, qty: i.qty }));

  state.presets.push({
    id: `preset-${Date.now()}`,
    name,
    scope,
    entries
  });
  saveState();
  els.presetNameInput.value = "";
  renderPresets();
});

syncSettingsInputs();
setView(activeSection);
updateSummary();
