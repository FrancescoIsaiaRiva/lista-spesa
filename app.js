import { INITIAL_ITEMS } from "./data.js";

const STORAGE_KEY = "spesa_a4_state_v11";

const DEFAULT_SETTINGS = {
  minFont: 5,
  maxFont: 10.5,
  splitFont: 7.5,
  colSwitchFont: 6.5,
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
        settings: Object.assign({}, DEFAULT_SETTINGS),
        sort: "aisle_desc",
        activeSection: "family",
        presets: [],
        previousList: null
      };
    }
    const parsed = JSON.parse(raw);
    const savedItems = cloneItems(parsed.items);
    const sort = VALID_SORTS.has(parsed.sort) ? parsed.sort : "aisle_desc";
    const activeSection = parsed.activeSection === "grandparents" ? "grandparents" : "family";
    return {
      items: savedItems.length > 0 ? savedItems : fallbackItems,
      settings: Object.assign({}, DEFAULT_SETTINGS, parsed.settings || {}),
      sort,
      activeSection,
      presets: Array.isArray(parsed.presets) ? parsed.presets : [],
      previousList: Array.isArray(parsed.previousList) ? parsed.previousList : null
    };
  } catch {
    return {
      items: fallbackItems,
      settings: Object.assign({}, DEFAULT_SETTINGS),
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

function applySettings() {
  document.documentElement.style.setProperty("--row-gap-sheet", `${state.settings.rowGap}mm`);
  document.documentElement.style.setProperty("--box-padding", `${state.settings.boxPadding}mm`);
  document.documentElement.style.setProperty("--box-gap", `${state.settings.boxGap}mm`);
  document.documentElement.style.setProperty("--color-family", state.settings.colorFamily);
  document.documentElement.style.setProperty("--color-grandparents", state.settings.colorGrandparents);

  els.colorFamily.value = state.settings.colorFamily;
  els.colorGrandparents.value = state.settings.colorGrandparents;
  els.minFontInput.value = state.settings.minFont;
  els.maxFontInput.value = state.settings.maxFont;
  els.splitFontInput.value = state.settings.splitFont;
  els.colSwitchFontInput.value = state.settings.colSwitchFont;
  els.rowGapInput.value = state.settings.rowGap;
  els.boxPaddingInput.value = state.settings.boxPadding;
  els.boxGapInput.value = state.settings.boxGap;
  els.markerSelect.value = state.settings.markerMode;
  els.markerCustomInput.value = state.settings.markerCustom;
  els.markerCustomInput.classList.toggle("hidden", state.settings.markerMode !== "custom");
  els.autoSplitRatio.checked = Boolean(state.settings.autoSplitRatio);
  els.autoColumnsFamily.checked = Boolean(state.settings.autoColumnsFamily);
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

function buildSectionHTML(sectionKey) {
  const selected = state.items.filter(i => i.section === sectionKey && i.qty > 0);
  const groups = new Map();

  for (const item of selected) {
    const key = normalizeAisle(item.aisle);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }

  const sortedAisles = [...groups.keys()].sort((a, b) => aisleRank(b) - aisleRank(a));
  if (!sortedAisles.length) return "";

  const marker = escapeHTML(getActiveMarker());
  let html = "";
  for (const aisle of sortedAisles) {
    const items = groups.get(aisle).sort((a, b) => a.name.localeCompare(b.name, "it"));
    html += `<div class="aisle-block"><div class="aisle-title">CORSIA ${escapeHTML(aisle)}</div>`;
    for (const it of items) {
      const qtyLabel = it.qty > 1 ? `<span class="item-qty">x${it.qty}</span>` : "";
      const isExtremeWord = !/\s/.test(it.name) && it.name.length > 28;
      html += `
        <div class="item-line">
          <span class="item-marker" aria-hidden="true">${marker}</span>
          <span class="item-name ${it.bold ? "is-bold" : ""} ${isExtremeWord ? "force-wrap" : ""}">${escapeHTML(it.name)}</span>
          ${qtyLabel}
        </div>
      `;
    }
    html += `</div>`;
  }
  return html;
}

function getSectionStats(sectionKey) {
  const selected = state.items.filter(i => i.section === sectionKey && i.qty > 0);
  const aisles = new Set(selected.map(i => normalizeAisle(i.aisle)));
  const longLines = selected.filter(i => i.name.length > 26).length;
  const units = selected.length + aisles.size * 1.8 + longLines * 0.6;
  return { count: selected.length, aisles: aisles.size, units };
}

function fitSheetToOnePage() {
  els.colFamily.innerHTML = buildSectionHTML("family");
  els.colGrandparents.innerHTML = buildSectionHTML("grandparents");

  const minFs = Math.max(1.5, Number(state.settings.minFont) || 5);
  const maxFs = Math.max(minFs, Number(state.settings.maxFont) || 10.5);
  const splitFs = Math.max(minFs, Math.min(maxFs, Number(state.settings.splitFont) || 7.5));
  const colSwitchFs = Math.max(minFs, Math.min(maxFs, Number(state.settings.colSwitchFont) || 6.5));

  const fam = getSectionStats("family");
  const non = getSectionStats("grandparents");
  const totalSelected = fam.count + non.count;

  const rowPitchPt = maxFs + (Number(state.settings.rowGap) || 0) * 1.6;
  const usableUnitsPerCol = Math.max(12, (275 * 2.83) / Math.max(6, rowPitchPt));

  let ratio = "1fr 1fr";
  let ratioLabel = "50/50";
  let familyCols = 1;

  const maxUnitsHalf = Math.max(fam.units, non.units);
  let fs = Math.min(maxFs, Math.max(minFs, (275 * 2.83) / Math.max(1, maxUnitsHalf * 1.55)));

  if (!state.settings.autoSplitRatio) {
    ratio = "1fr 1fr";
    ratioLabel = "50/50";
    if (state.settings.autoColumnsFamily && fam.units > usableUnitsPerCol * 0.85) {
      familyCols = 2;
      fs = Math.min(maxFs, Math.max(minFs, fs * 1.25));
    }
  } else {
    if (fs < splitFs && fam.units >= non.units) {
      ratio = "2fr 1fr";
      ratioLabel = "2/3-1/3";
      const famUnits23 = fam.units * 0.72;
      const nonUnits13 = non.units * 1.45;
      fs = Math.min(maxFs, Math.max(minFs, (275 * 2.83) / Math.max(1, Math.max(famUnits23, nonUnits13) * 1.55)));
    }

    if (state.settings.autoColumnsFamily && fs < colSwitchFs && fam.count >= 8) {
      ratio = "2fr 1fr";
      ratioLabel = "2/3-1/3";
      familyCols = 2;
      const famUnits2Col = fam.units * 0.45;
      const nonUnits13 = non.units * 1.45;
      fs = Math.min(maxFs, Math.max(minFs, (275 * 2.83) / Math.max(1, Math.max(famUnits2Col, nonUnits13) * 1.55)));
    }
  }

  els.a4Sheet.style.setProperty("--sheet-cols", ratio);
  els.a4Sheet.style.setProperty("--family-cols", String(familyCols));
  els.a4Sheet.style.setProperty("--font-size-sheet", `${fs.toFixed(2)}pt`);

  els.fitStatus.textContent =
    `Tutti i ${totalSelected} prodotti su 1 A4 · ${fs.toFixed(2)}pt · Riquadri ${ratioLabel} · Famiglia ${familyCols} col.`;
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
    applySettings();
    fitSheetToOnePage();

    if (typeof window.html2canvas !== "function" || !window.jspdf?.jsPDF) {
      window.print();
      return;
    }

    // Cattura su un clone offscreen con larghezza A4 fissa per evitare clip su mobile
    const clone = els.a4Sheet.cloneNode(true);
    clone.style.position = "fixed";
    clone.style.left = "-99999px";
    clone.style.top = "0";
    clone.style.width = "210mm";
    clone.style.minHeight = "297mm";
    clone.style.height = "auto";
    clone.style.boxShadow = "none";
    clone.style.transform = "none";
    document.body.appendChild(clone);

    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

    const canvas = await window.html2canvas(clone, {
      scale: 2,
      useCORS: true,
      backgroundColor: "#ffffff",
      logging: false
    });

    document.body.removeChild(clone);

    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });

    const pageW = 210;
    const pageH = 297;
    const margin = 5;
    const maxW = pageW - margin * 2;
    const maxH = pageH - margin * 2;

    const imgRatio = canvas.width / canvas.height;
    let drawW = maxW;
    let drawH = drawW / imgRatio;

    if (drawH > maxH) {
      drawH = maxH;
      drawW = drawH * imgRatio;
    }

    const offsetX = (pageW - drawW) / 2;
    const offsetY = margin;

    const imgData = canvas.toDataURL("image/jpeg", 0.94);
    pdf.addImage(imgData, "JPEG", offsetX, offsetY, drawW, drawH, undefined, "FAST");

    const stamp = new Date().toISOString().slice(0, 10);
    pdf.save(`lista-spesa-a4-${stamp}.pdf`);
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
      applySettings();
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
  applySettings();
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
  state.settings.minFont = Number(els.minFontInput.value) || 1.5;
  state.settings.maxFont = Number(els.maxFontInput.value) || 10.5;
  state.settings.splitFont = Number(els.splitFontInput.value) || 7.5;
  state.settings.colSwitchFont = Number(els.colSwitchFontInput.value) || 6.5;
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
  applySettings();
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

applySettings();
setView(activeSection);
updateSummary();
