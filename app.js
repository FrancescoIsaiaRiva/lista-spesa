import { INITIAL_ITEMS } from "./data.js";

const STORAGE_KEY = "spesa_a4_state_v5";

const DEFAULT_SETTINGS = {
  minFont: 5,
  maxFont: 10.5,
  rowGap: 0.8,
  markerMode: "●",
  markerCustom: "•",
  colorFamily: "#111827",
  colorGrandparents: "#b91c1c"
};

function escapeHTML(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function cloneItems(items) {
  return (Array.isArray(items) ? items : []).map((it, idx) => ({
    id: it.id || `item-${idx}`,
    section: it.section === "grandparents" ? "grandparents" : "family",
    aisle: String(it.aisle ?? "0"),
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
      return { items: fallbackItems, settings: Object.assign({}, DEFAULT_SETTINGS) };
    }
    const parsed = JSON.parse(raw);
    const savedItems = cloneItems(parsed.items);
    return {
      items: savedItems.length > 0 ? savedItems : fallbackItems,
      settings: Object.assign({}, DEFAULT_SETTINGS, parsed.settings || {})
    };
  } catch {
    return { items: fallbackItems, settings: Object.assign({}, DEFAULT_SETTINGS) };
  }
}

let state = loadState();
let activeSection = "family";

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignora errori di quota/privacy
  }
}

const els = {
  tabFamily: document.getElementById("tabFamily"),
  tabGrandparents: document.getElementById("tabGrandparents"),
  tabPrint: document.getElementById("tabPrint"),
  viewCatalog: document.getElementById("viewCatalog"),
  viewPrint: document.getElementById("viewPrint"),
  searchInput: document.getElementById("searchInput"),
  sortSelect: document.getElementById("sortSelect"),
  btnResetSection: document.getElementById("btnResetSection"),
  addProductForm: document.getElementById("addProductForm"),
  productList: document.getElementById("productList"),
  summaryCounts: document.getElementById("summaryCounts"),
  minFontInput: document.getElementById("minFontInput"),
  maxFontInput: document.getElementById("maxFontInput"),
  rowGapInput: document.getElementById("rowGapInput"),
  markerSelect: document.getElementById("markerSelect"),
  markerCustomInput: document.getElementById("markerCustomInput"),
  colorFamily: document.getElementById("colorFamily"),
  colorGrandparents: document.getElementById("colorGrandparents"),
  btnAutoFit: document.getElementById("btnAutoFit"),
  btnPrint: document.getElementById("btnPrint"),
  a4Sheet: document.getElementById("a4Sheet"),
  colFamily: document.getElementById("colFamily"),
  colGrandparents: document.getElementById("colGrandparents"),
  fitStatus: document.getElementById("fitStatus")
};

function aisleRank(aisle) {
  const s = String(aisle).toUpperCase();
  if (s.includes("CÀSA") || s.includes("CASA")) return 999;
  const n = Number(aisle);
  return Number.isFinite(n) ? n : -1;
}

function getActiveMarker() {
  if (state.settings.markerMode === "custom") {
    const custom = String(state.settings.markerCustom || "").trim();
    return custom || "•";
  }
  return state.settings.markerMode || "●";
}

function applySettings() {
  document.documentElement.style.setProperty("--row-gap-sheet", `${state.settings.rowGap}mm`);
  document.documentElement.style.setProperty("--color-family", state.settings.colorFamily);
  document.documentElement.style.setProperty("--color-grandparents", state.settings.colorGrandparents);
  els.colorFamily.value = state.settings.colorFamily;
  els.colorGrandparents.value = state.settings.colorGrandparents;
  els.minFontInput.value = state.settings.minFont;
  els.maxFontInput.value = state.settings.maxFont;
  els.rowGapInput.value = state.settings.rowGap;
  els.markerSelect.value = state.settings.markerMode;
  els.markerCustomInput.value = state.settings.markerCustom;
  els.markerCustomInput.classList.toggle("hidden", state.settings.markerMode !== "custom");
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

  if (mode === "print") {
    els.viewCatalog.classList.add("hidden");
    els.viewPrint.classList.remove("hidden");
    fitSheetToOnePage();
  } else {
    activeSection = mode;
    els.viewPrint.classList.add("hidden");
    els.viewCatalog.classList.remove("hidden");
    renderList();
  }
}

function renderList() {
  const q = els.searchInput.value.trim().toLowerCase();
  const sort = els.sortSelect.value;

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
    const empty = document.createElement("div");
    empty.className = "prod-row";
    empty.innerHTML = `<span>Nessun prodotto trovato.</span>`;
    const restoreBtn = document.createElement("button");
    restoreBtn.type = "button";
    restoreBtn.className = "secondary";
    restoreBtn.textContent = "Ripristina catalogo";
    restoreBtn.addEventListener("click", () => {
      state.items = cloneItems(INITIAL_ITEMS);
      saveState();
      renderList();
      updateSummary();
    });
    empty.appendChild(restoreBtn);
    els.productList.appendChild(empty);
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

    const boldBtn = document.createElement("button");
    boldBtn.type = "button";
    boldBtn.className = `secondary icon-btn ${item.bold ? "active-bold" : ""}`;
    boldBtn.title = "Grassetto (solo qui)";
    boldBtn.textContent = "B";
    boldBtn.addEventListener("click", () => {
      item.bold = !item.bold;
      saveState();
      renderList();
    });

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
    actions.append(boldBtn, editBtn, qtyBox);
    row.append(main, actions);
    els.productList.appendChild(row);
  }
}

function buildSectionHTML(sectionKey) {
  const selected = state.items.filter(i => i.section === sectionKey && i.qty > 0);
  const groups = new Map();

  for (const item of selected) {
    const key = String(item.aisle);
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

function fitSheetToOnePage() {
  els.colFamily.innerHTML = buildSectionHTML("family");
  els.colGrandparents.innerHTML = buildSectionHTML("grandparents");

  const minFs = Math.max(2.5, Number(state.settings.minFont) || 5);
  const maxFs = Math.max(minFs, Number(state.settings.maxFont) || 10.5);

  let current = maxFs;
  let overflow = true;

  for (let fs = maxFs; fs >= minFs; fs -= 0.25) {
    current = fs;
    els.a4Sheet.style.setProperty("--font-size-sheet", `${fs}pt`);
    const hasOverflow =
      els.colFamily.scrollHeight > els.colFamily.clientHeight + 1 ||
      els.colGrandparents.scrollHeight > els.colGrandparents.clientHeight + 1;
    if (!hasOverflow) {
      overflow = false;
      break;
    }
  }

  els.fitStatus.textContent = overflow
    ? `Attenzione: anche a ${minFs}pt c'è ancora overflow (abbassa il font min, riduci lo spazio righe o togli qualche voce).`
    : `Adattato su 1 foglio A4 a ${current.toFixed(2)}pt.`;
}

els.tabFamily.addEventListener("click", () => setView("family"));
els.tabGrandparents.addEventListener("click", () => setView("grandparents"));
els.tabPrint.addEventListener("click", () => setView("print"));

[els.searchInput, els.sortSelect].forEach(el => el.addEventListener("input", renderList));

els.addProductForm.addEventListener("submit", e => {
  e.preventDefault();
  const name = document.getElementById("newName").value.trim().toUpperCase();
  const aisle = document.getElementById("newAisle").value.trim().toUpperCase();
  const qty = Math.max(1, parseInt(document.getElementById("newQty").value, 10) || 1);
  const bold = document.getElementById("newBold").checked;
  if (!name || !aisle) return;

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
  document.getElementById("newQty").value = "1";
  renderList();
  updateSummary();
});

els.btnResetSection.addEventListener("click", () => {
  const label = activeSection === "family" ? "Famiglia" : "Nonni";
  if (!confirm(`Azzerare tutte le quantità di ${label}?`)) return;
  state.items.forEach(i => { if (i.section === activeSection) i.qty = 0; });
  saveState();
  renderList();
  updateSummary();
});

const onSettingsChange = () => {
  state.settings.minFont = Number(els.minFontInput.value) || 2.5;
  state.settings.maxFont = Number(els.maxFontInput.value) || 10.5;
  state.settings.rowGap = Math.max(0, Number(els.rowGapInput.value) || 0);
  state.settings.markerMode = els.markerSelect.value;
  state.settings.markerCustom = els.markerCustomInput.value;
  state.settings.colorFamily = els.colorFamily.value;
  state.settings.colorGrandparents = els.colorGrandparents.value;
  saveState();
  applySettings();
  fitSheetToOnePage();
};

[
  els.minFontInput,
  els.maxFontInput,
  els.rowGapInput,
  els.markerSelect,
  els.markerCustomInput,
  els.colorFamily,
  els.colorGrandparents
].forEach(el => {
  el.addEventListener("input", onSettingsChange);
  el.addEventListener("change", onSettingsChange);
});

els.btnAutoFit.addEventListener("click", fitSheetToOnePage);
els.btnPrint.addEventListener("click", () => {
  fitSheetToOnePage();
  window.print();
});

applySettings();
renderList();
updateSummary();
