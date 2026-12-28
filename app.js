import { INITIAL_ITEMS } from "./data.js";

const STORAGE_KEY = "spesa_a4_state_v1";

const defaultState = {
  items: INITIAL_ITEMS,
  settings: {
    minFont: 5.5,
    maxFont: 10.5,
    colorGrandparents: "#b91c1c",
    colorFamily: "#111827"
  }
};

let state = loadState();

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(defaultState);
    const parsed = JSON.parse(raw);
    return {
      items: Array.isArray(parsed.items) ? parsed.items : structuredClone(defaultState.items),
      settings: { ...defaultState.settings, ...(parsed.settings || {}) }
    };
  } catch {
    return structuredClone(defaultState);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

const els = {
  tabSelect: document.getElementById("tabSelect"),
  tabPrint: document.getElementById("tabPrint"),
  viewSelect: document.getElementById("viewSelect"),
  viewPrint: document.getElementById("viewPrint"),
  searchInput: document.getElementById("searchInput"),
  sortSelect: document.getElementById("sortSelect"),
  filterSection: document.getElementById("filterSection"),
  productList: document.getElementById("productList"),
  summaryCounts: document.getElementById("summaryCounts"),
  addProductForm: document.getElementById("addProductForm"),
  btnResetQty: document.getElementById("btnResetQty"),
  minFontInput: document.getElementById("minFontInput"),
  maxFontInput: document.getElementById("maxFontInput"),
  colorGrandparents: document.getElementById("colorGrandparents"),
  colorFamily: document.getElementById("colorFamily"),
  btnAutoFit: document.getElementById("btnAutoFit"),
  btnPrint: document.getElementById("btnPrint"),
  a4Sheet: document.getElementById("a4Sheet"),
  colGrandparents: document.getElementById("colGrandparents"),
  colFamily: document.getElementById("colFamily"),
  fitStatus: document.getElementById("fitStatus")
};

function aisleRank(aisle) {
  if (String(aisle).toUpperCase().includes("CÀSA") || String(aisle).toUpperCase().includes("CASA")) return 999;
  const n = Number(aisle);
  return Number.isFinite(n) ? n : -1;
}

function applyColors() {
  document.documentElement.style.setProperty("--color-grandparents", state.settings.colorGrandparents);
  document.documentElement.style.setProperty("--color-family", state.settings.colorFamily);
  els.colorGrandparents.value = state.settings.colorGrandparents;
  els.colorFamily.value = state.settings.colorFamily;
  els.minFontInput.value = state.settings.minFont;
  els.maxFontInput.value = state.settings.maxFont;
}

function updateSummary() {
  const fam = state.items.filter(i => i.section === "family" && i.qty > 0).length;
  const non = state.items.filter(i => i.section === "grandparents" && i.qty > 0).length;
  els.summaryCounts.textContent = `${fam + non} selezionati (Famiglia: ${fam}, Nonni: ${non})`;
}

function renderList() {
  const q = els.searchInput.value.trim().toLowerCase();
  const sec = els.filterSection.value;
  const sort = els.sortSelect.value;

  let list = state.items.filter(item => {
    if (sec !== "all" && item.section !== sec) return false;
    if (q && !item.name.toLowerCase().includes(q) && !String(item.aisle).toLowerCase().includes(q)) return false;
    return true;
  });

  list.sort((a, b) => {
    if (sort === "alpha") return a.name.localeCompare(b.name, "it");
    if (sort === "aisle_asc") return aisleRank(a.aisle) - aisleRank(b.aisle) || a.name.localeCompare(b.name, "it");
    if (sort === "selected") return (b.qty > 0) - (a.qty > 0) || aisleRank(b.aisle) - aisleRank(a.aisle);
    return aisleRank(b.aisle) - aisleRank(a.aisle) || a.name.localeCompare(b.name, "it");
  });

  els.productList.innerHTML = "";
  for (const item of list) {
    const row = document.createElement("div");
    row.className = `prod-row ${item.qty > 0 ? "selected" : ""}`;

    const main = document.createElement("div");
    main.className = "prod-main";
    main.innerHTML = `
      <span class="badge ${item.section}">${item.section === "grandparents" ? "NONNI" : "FAMIGLIA"}</span>
      <span class="aisle-tag">C.${item.aisle}</span>
      <span class="prod-name">${item.name}</span>
    `;
    main.addEventListener("click", () => {
      item.qty = item.qty > 0 ? 0 : 1;
      saveState();
      renderList();
      updateSummary();
    });

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "secondary icon-btn";
    editBtn.title = "Rinomina solo in questa sezione";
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
    row.append(main, editBtn, qtyBox);
    els.productList.appendChild(row);
  }
}

function buildSectionHTML(sectionKey, title) {
  const selected = state.items.filter(i => i.section === sectionKey && i.qty > 0);
  const groups = new Map();

  for (const item of selected) {
    const key = String(item.aisle);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }

  const sortedAisles = [...groups.keys()].sort((a, b) => aisleRank(b) - aisleRank(a));
  let html = `<div class="aisle-title">${title}</div>`;

  if (!sortedAisles.length) {
    return html + `<div class="item-line"><span>—</span></div>`;
  }

  for (const aisle of sortedAisles) {
    const items = groups.get(aisle).sort((a, b) => a.name.localeCompare(b.name, "it"));
    html += `<div class="aisle-block"><div class="aisle-title">CORSIA ${aisle}</div>`;
    for (const it of items) {
      html += `<div class="item-line"><span>${it.name}</span><span class="item-qty">x${it.qty}</span></div>`;
    }
    html += `</div>`;
  }
  return html;
}

function fitSheetToOnePage() {
  els.colGrandparents.innerHTML = buildSectionHTML("grandparents", "NONNI");
  els.colFamily.innerHTML = buildSectionHTML("family", "FAMIGLIA");

  const minFs = Math.max(3, Number(state.settings.minFont) || 5.5);
  const maxFs = Math.max(minFs, Number(state.settings.maxFont) || 10.5);

  let current = maxFs;
  let overflow = true;

  for (let fs = maxFs; fs >= minFs; fs -= 0.25) {
    current = fs;
    els.a4Sheet.style.setProperty("--font-size-sheet", `${fs}pt`);
    const hasOverflow =
      els.colGrandparents.scrollHeight > els.colGrandparents.clientHeight + 1 ||
      els.colFamily.scrollHeight > els.colFamily.clientHeight + 1;
    if (!hasOverflow) {
      overflow = false;
      break;
    }
  }

  els.fitStatus.textContent = overflow
    ? `Attenzione: anche a ${minFs}pt c'è ancora overflow (riduci il font min o togli qualche voce).`
    : `Adattato su 1 foglio A4 a ${current.toFixed(2)}pt.`;
}

// Eventi
els.tabSelect.addEventListener("click", () => {
  els.tabSelect.classList.add("active");
  els.tabPrint.classList.remove("active");
  els.viewSelect.classList.remove("hidden");
  els.viewPrint.classList.add("hidden");
});

els.tabPrint.addEventListener("click", () => {
  els.tabPrint.classList.add("active");
  els.tabSelect.classList.remove("active");
  els.viewPrint.classList.remove("hidden");
  els.viewSelect.classList.add("hidden");
  fitSheetToOnePage();
});

[els.searchInput, els.sortSelect, els.filterSection].forEach(el => el.addEventListener("input", renderList));

els.addProductForm.addEventListener("submit", e => {
  e.preventDefault();
  const section = document.getElementById("newSection").value;
  const name = document.getElementById("newName").value.trim().toUpperCase();
  const aisle = document.getElementById("newAisle").value.trim().toUpperCase();
  const qty = Math.max(1, parseInt(document.getElementById("newQty").value, 10) || 1);
  if (!name || !aisle) return;

  state.items.push({
    id: `custom-${Date.now()}`,
    section,
    aisle,
    name,
    qty
  });
  saveState();
  e.target.reset();
  document.getElementById("newQty").value = "1";
  renderList();
  updateSummary();
});

els.btnResetQty.addEventListener("click", () => {
  if (!confirm("Azzerare tutte le quantità selezionate?")) return;
  state.items.forEach(i => { i.qty = 0; });
  saveState();
  renderList();
  updateSummary();
});

const onSettingsChange = () => {
  state.settings.minFont = Number(els.minFontInput.value) || 4;
  state.settings.maxFont = Number(els.maxFontInput.value) || 10.5;
  state.settings.colorGrandparents = els.colorGrandparents.value;
  state.settings.colorFamily = els.colorFamily.value;
  saveState();
  applyColors();
  fitSheetToOnePage();
};

[els.minFontInput, els.maxFontInput, els.colorGrandparents, els.colorFamily].forEach(el => {
  el.addEventListener("input", onSettingsChange);
});

els.btnAutoFit.addEventListener("click", fitSheetToOnePage);
els.btnPrint.addEventListener("click", () => {
  fitSheetToOnePage();
  window.print();
});

// Init
applyColors();
renderList();
updateSummary();
