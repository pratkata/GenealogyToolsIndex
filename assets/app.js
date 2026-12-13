(function () {
  const BOOKMARKS_KEY = "gti_saved_resources_v1";
  const CHECKS_KEY = "gti_checklist_progress_v1";
  const REGION_FIELDS = [
    "Top-Level Division",
    "Intermediate Division",
    "Local Civil & Land Units",
    "Ecclesiastical / Tribal / Community Units",
  ];
  const KEY_RULES = [
    "Record as of the event date: log both historical boundaries and modern equivalents when counties or districts split.",
    "Separate civil from religious: in Ireland, Scotland, and Quebec, civil parishes and church parishes frequently have different names and boundaries.",
    "Prioritize the smallest land unit: capture Townland (Ireland), Lot & Concession (Ontario), or Sec-Twp-Rng (U.S./Western Canada).",
    "Anchor Native American lines to the BIA Agency and Band: federal BIA rolls are organized by Agency and Tribe/Band, not U.S. county.",
  ];
  const IRISH_EXAMPLE = {
    title: "Worked Example (Anonymized Irish Migration Link)",
    rows: [
      ["Primary Subject(s) & Date Range", "Patrick & Mary Brennan (synthetic example) | ca. 1840–1868"],
      ["Country / Sovereign Nation", "Ireland (Province of Munster)"],
      ["Top-Level Division", "County Waterford"],
      ["Intermediate Division", "Clonmel Poor Law Union / Ballymacarbry Dispensary District"],
      ["Local Civil Unit", "Kilronan Civil Parish; Glenahiry Barony"],
      ["Ecclesiastical / Community Unit", "Fourmilewater & Newcastle Catholic Parish (Diocese of Waterford & Lismore)"],
      ["Micro-Level / Land Description", "Townland of Knockaunbrandaun"],
      ["Boundary Changes Noted", "Clonmel PLU straddles Co. Tipperary and Co. Waterford; civil registration indexed under Clonmel SRD."],
      ["Primary Repositories", "NLI Catholic Parish Registers; AskAboutIreland (Griffith's Valuation); IrishGenealogy.ie"],
    ],
  };

  function loadJson(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveJson(key, val) {
    try {
      window.localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {
      /* ignore storage errors */
    }
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function uniqueValues(items, key) {
    return Array.from(new Set(items.map((item) => item[key]).filter(Boolean))).sort();
  }

  function populateSelect(select, label, values) {
    select.textContent = "";
    const allOpt = el("option", "", "All " + label);
    allOpt.value = "";
    select.appendChild(allOpt);
    values.forEach((v) => {
      const opt = el("option", "", v);
      opt.value = v;
      select.appendChild(opt);
    });
  }

  function warWindowText(warLabel, birthYearRaw) {
    const m = warLabel.match(/\((\d{4})\D+(\d{4})\)/);
    if (!m) return "";
    const start = Number(m[1]);
    const end = Number(m[2]);
    let msg = "Approx. eligible birth years (ages 16–50): " + (start - 50) + "–" + (end - 16) + ".";
    if (/^\d{4}$/.test(birthYearRaw)) {
      const b = Number(birthYearRaw);
      const a0 = Math.max(start, b + 16);
      const a1 = Math.min(end, b + 50);
      msg += a0 <= a1
        ? " Ancestor age 16–50 overlap: " + a0 + "–" + a1 + "."
        : " Outside typical ages 16–50 for this conflict.";
    }
    return msg;
  }

  async function init() {
    const mount = document.getElementById("gti-app");
    if (!mount) return;
    mount.textContent = "Loading curated directory, jurisdiction reference, and checklists...";

    let resources = [];
    let regions = {};
    let checklists = {};
    try {
      const [r1, r2, r3] = await Promise.all([
        fetch("data/genealogyResources.json").then((r) => r.json()),
        fetch("data/regions.json").then((r) => r.json()),
        fetch("data/checklists.json").then((r) => r.json()),
      ]);
      resources = r1;
      regions = r2;
      checklists = r3;
    } catch (err) {
      mount.textContent = "Could not load directory JSON files (" + err.message + "). Serve via a web server rather than file://.";
      return;
    }

    mount.textContent = "";
    const shell = el("div", "gti-shell");

    const tabBar = el("div", "gti-tabs");
    const panels = {};
    const tabDefs = [
      ["directory", "Free Resource Directory (" + resources.length + ")"],
      ["jurisdictions", "6-Region Jurisdiction Reference"],
      ["checklists", "Interactive Checklists"],
    ];

    function activateTab(id) {
      Array.from(tabBar.children).forEach((btn) => {
        btn.classList.toggle("is-active", btn.dataset.tab === id);
      });
      Object.keys(panels).forEach((k) => {
        panels[k].classList.toggle("is-active", k === id);
      });
    }

    tabDefs.forEach(([id, title], idx) => {
      const btn = el("button", "gti-tab" + (idx === 0 ? " is-active" : ""), title);
      btn.type = "button";
      btn.dataset.tab = id;
      btn.addEventListener("click", () => activateTab(id));
      tabBar.appendChild(btn);

      const panel = el("div", "gti-panel" + (idx === 0 ? " is-active" : ""));
      panels[id] = panel;
    });

    shell.appendChild(tabBar);

    // --- Panel 1: Resource Directory ---
    const dirPanel = panels.directory;
    const controls = el("div", "gti-controls");

    const qField = el("div", "gti-field");
    qField.appendChild(el("label", "", "Search name or notes"));
    const searchInput = document.createElement("input");
    searchInput.type = "search";
    searchInput.placeholder = "e.g., Griffith, BIA, census, PERSI...";
    qField.appendChild(searchInput);
    controls.appendChild(qField);

    const selects = {};
    [
      ["region", "Regions"],
      ["level", "Levels"],
      ["category", "Categories"],
      ["access_type", "Access Types"],
    ].forEach(([key, label]) => {
      const wrap = el("div", "gti-field");
      wrap.appendChild(el("label", "", label));
      const sel = document.createElement("select");
      populateSelect(sel, label.toLowerCase(), uniqueValues(resources, key));
      selects[key] = sel;
      wrap.appendChild(sel);
      controls.appendChild(wrap);
    });

    const bmField = el("div", "gti-field");
    const bmLabel = el("label", "gti-check-item");
    const bmOnly = document.createElement("input");
    bmOnly.type = "checkbox";
    bmLabel.appendChild(bmOnly);
    bmLabel.appendChild(el("span", "", "Bookmarks only"));
    bmField.appendChild(bmLabel);
    controls.appendChild(bmField);

    dirPanel.appendChild(controls);

    const metaRow = el("div", "gti-meta");
    const countLabel = el("span", "", "");
    metaRow.appendChild(countLabel);
    dirPanel.appendChild(metaRow);

    const cards = el("div", "gti-cards");
    dirPanel.appendChild(cards);

    let bookmarks = new Set(loadJson(BOOKMARKS_KEY, []));

    function renderDirectory() {
      const q = searchInput.value.trim().toLowerCase();
      const filtered = resources.filter((item) => {
        if (q && !(item.name + " " + item.notes + " " + item.region + " " + item.category).toLowerCase().includes(q)) {
          return false;
        }
        for (const key of Object.keys(selects)) {
          if (selects[key].value && item[key] !== selects[key].value) return false;
        }
        if (bmOnly.checked && !bookmarks.has(item.url)) return false;
        return true;
      });

      countLabel.textContent = "Showing " + filtered.length + " of " + resources.length + " free portals (" + bookmarks.size + " bookmarked locally)";
      cards.textContent = "";

      filtered.forEach((item) => {
        const card = el("div", "gti-card");
        const head = el("div", "gti-card-head");

        const titleLink = document.createElement("a");
        titleLink.className = "gti-card-title";
        titleLink.href = item.url;
        titleLink.target = "_blank";
        titleLink.rel = "noopener noreferrer";
        titleLink.textContent = item.name;
        head.appendChild(titleLink);

        const bmBtn = el("button", "gti-bookmark-btn" + (bookmarks.has(item.url) ? " is-saved" : ""), bookmarks.has(item.url) ? "Saved" : "Save");
        bmBtn.type = "button";
        bmBtn.addEventListener("click", () => {
          if (bookmarks.has(item.url)) bookmarks.delete(item.url);
          else bookmarks.add(item.url);
          saveJson(BOOKMARKS_KEY, Array.from(bookmarks));
          renderDirectory();
        });
        head.appendChild(bmBtn);
        card.appendChild(head);

        const badges = el("div", "gti-badges");
        badges.appendChild(el("span", "gti-badge", item.region));
        badges.appendChild(el("span", "gti-badge", item.level));
        badges.appendChild(el("span", "gti-badge", item.category));
        badges.appendChild(el("span", "gti-badge access-" + item.access_type, item.access_type));
        card.appendChild(badges);

        card.appendChild(el("p", "", item.notes));
        cards.appendChild(card);
      });
    }

    searchInput.addEventListener("input", renderDirectory);
    bmOnly.addEventListener("change", renderDirectory);
    Object.values(selects).forEach((s) => s.addEventListener("change", renderDirectory));
    renderDirectory();

    // --- Panel 2: 6-Region Jurisdiction Reference ---
    const jurPanel = panels.jurisdictions;
    jurPanel.appendChild(el("div", "gti-note", "Genealogical records are filed under historical boundaries as of the event date. Separate civil boundaries from ecclesiastical or tribal boundaries."));

    const regionField = el("div", "gti-field");
    regionField.style.maxWidth = "340px";
    regionField.appendChild(el("label", "", "Select Region Preset"));
    const regionSelect = document.createElement("select");
    Object.keys(regions).forEach((r) => {
      const opt = el("option", "", r);
      opt.value = r;
      regionSelect.appendChild(opt);
    });
    regionField.appendChild(regionSelect);
    jurPanel.appendChild(regionField);

    const jurTable = el("table", "gti-table");
    jurPanel.appendChild(jurTable);

    const rulesBox = el("div", "gti-checklist-group");
    rulesBox.appendChild(el("h4", "", "Key Jurisdiction Rules"));
    const ruleList = document.createElement("ol");
    KEY_RULES.forEach((rule) => ruleList.appendChild(el("li", "", rule)));
    rulesBox.appendChild(ruleList);
    jurPanel.appendChild(rulesBox);

    const exBox = el("div", "gti-checklist-group");
    exBox.appendChild(el("h4", "", IRISH_EXAMPLE.title));
    const exTable = el("table", "gti-table");
    IRISH_EXAMPLE.rows.forEach(([k, v]) => {
      const tr = document.createElement("tr");
      tr.appendChild(el("th", "", k));
      tr.appendChild(el("td", "", v));
      exTable.appendChild(tr);
    });
    exBox.appendChild(exTable);
    jurPanel.appendChild(exBox);

    function renderJurisdiction() {
      jurTable.textContent = "";
      const labels = regions[regionSelect.value] || [];
      REGION_FIELDS.forEach((fieldName, i) => {
        const tr = document.createElement("tr");
        tr.appendChild(el("th", "", fieldName));
        tr.appendChild(el("td", "", labels[i] || ""));
        jurTable.appendChild(tr);
      });
    }
    regionSelect.addEventListener("change", renderJurisdiction);
    renderJurisdiction();

    // --- Panel 3: Interactive Checklists ---
    const chkPanel = panels.checklists;
    const birthWrap = el("div", "gti-controls");
    const byField = el("div", "gti-field");
    byField.appendChild(el("label", "", "Optional ancestor birth year (for U.S. military conflict windows)"));
    const birthInput = document.createElement("input");
    birthInput.type = "text";
    birthInput.placeholder = "e.g., 1893";
    byField.appendChild(birthInput);
    birthWrap.appendChild(byField);

    const warFilterField = el("div", "gti-field");
    warFilterField.appendChild(el("label", "", "Filter Checklist Group"));
    const chkGroupSelect = document.createElement("select");
    populateSelect(chkGroupSelect, "checklist groups", Object.keys(checklists));
    warFilterField.appendChild(chkGroupSelect);
    birthWrap.appendChild(warFilterField);
    chkPanel.appendChild(birthWrap);

    const chkContainer = el("div", "");
    chkPanel.appendChild(chkContainer);
    const savedProgress = loadJson(CHECKS_KEY, {});

    function renderChecklists() {
      chkContainer.textContent = "";
      const byVal = birthInput.value.trim();
      Object.keys(checklists).forEach((group) => {
        if (chkGroupSelect.value && chkGroupSelect.value !== group) return;
        const box = el("div", "gti-checklist-group");
        box.appendChild(el("h4", "", group));
        const hint = warWindowText(group, byVal);
        if (hint) box.appendChild(el("div", "gti-note", hint));
        if (group.startsWith("World War II")) {
          box.appendChild(el("div", "gti-note", "Note: 1973 NPRC fire destroyed ~80% of Army and ~75% of Air Force personnel files."));
        }
        checklists[group].forEach((step) => {
          const itemKey = group + "::" + step;
          const lbl = el("label", "gti-check-item");
          const cb = document.createElement("input");
          cb.type = "checkbox";
          cb.checked = Boolean(savedProgress[itemKey]);
          cb.addEventListener("change", () => {
            savedProgress[itemKey] = cb.checked;
            saveJson(CHECKS_KEY, savedProgress);
          });
          lbl.appendChild(cb);
          lbl.appendChild(el("span", "", step));
          box.appendChild(lbl);
        });
        chkContainer.appendChild(box);
      });
    }

    birthInput.addEventListener("input", renderChecklists);
    chkGroupSelect.addEventListener("change", renderChecklists);
    renderChecklists();

    Object.values(panels).forEach((p) => shell.appendChild(p));
    mount.appendChild(shell);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
