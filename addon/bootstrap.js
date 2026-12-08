"use strict";

// Based on upstream v1.1.0. venue.js is kept byte-for-byte unchanged.
const activationPref = "extensions.venueYearPrefix.activatedAt";
const autoPref = "extensions.venueYearPrefix.autoLookup";
const manualPref = "extensions.venueYearPrefix.manualLabel.";
const arxivPrefix = /^\s*\[arXiv (?:19|20)\d{2}\]\s*/i;
const queuedItems = new Map(), lookupCache = new Map();
const windows = new Set(), sidebarViews = new Map();
let observerID, timer, processing = false, active = false, activatedAt;
let venue, lookup, catalog, titleLookup, sectionID, localeRegistry;
let generation = 0, manualBatch;
let lastStatus = "尚未完成查询";

function install() {}
function uninstall() {}
function startup({rootURI}) {
  venue = {};
  for (const file of ["venue.js", "prefix-editor.js", "ccf-catalog.js", "title-search.js"])
    Services.scriptloader.loadSubScript(rootURI + file, venue, "UTF-8");
  lookup = venue.PrefixEditor; catalog = venue.CCFCatalog; titleLookup = venue.TitleSearch;
  if (typeof venue.venueYearTitle !== "function" || !lookup || !catalog || !titleLookup)
    throw new Error("Venue Year Prefix could not load its modules");
  activatedAt = Number(Zotero.Prefs.get(activationPref, true));
  if (!Number.isFinite(activatedAt) || activatedAt <= 0) {
    activatedAt = Math.floor(Date.now() / 1000) * 1000;
    Zotero.Prefs.set(activationPref, String(activatedAt), true);
  }
  registerSidebar(rootURI);
  active = true; generation++;
  observerID = Zotero.Notifier.registerObserver({
    notify(event, type, ids) {
      if (!active || type !== "item" || (event !== "add" && event !== "modify")) return;
      for (const id of ids) if (!queuedItems.has(id)) queuedItems.set(id, false);
      schedule();
    }
  }, ["item"], "venue-year-prefix");
  for (const win of Zotero.getMainWindows()) onMainWindowLoad({window:win});
}
function shutdown() {
  active = false; generation++;
  if (observerID) Zotero.Notifier.unregisterObserver(observerID);
  observerID = undefined;
  if (timer !== undefined) clearTimeout(timer);
  timer = undefined; queuedItems.clear(); lookupCache.clear(); manualBatch = null;
  if (sectionID) Zotero.ItemPaneManager.unregisterSection(sectionID);
  sectionID = undefined;
  for (const win of [...windows]) {
    win.document.l10n?.removeResourceIds(["venue-year-prefix.ftl"]);
    onMainWindowUnload({window:win});
  }
  sidebarViews.clear();
  localeRegistry?.removeSources(["venue-year-prefix"]); localeRegistry = undefined;
}
function schedule() {
  if (!active || processing || timer !== undefined || !queuedItems.size) return;
  timer = setTimeout(() => {
    timer = undefined;
    return processItems().catch(error => Zotero.logError(error));
  },125);
}

function itemMetadata(item) {
  const field = name => item.getField(name) || "";
  return {
    title: field("title"),
    type: Zotero.ItemTypes.getName(item.itemTypeID),
    date: field("date"),
    conference: field("conferenceName"),
    proceedings: field("proceedingsTitle"),
    publication: field("publicationTitle"),
    doi: field("DOI"),
    url: field("url"),
    archive: field("archive"),
    archiveID: field("archiveID"),
    repository: field("repository"),
    extra: field("extra")
  };
}

function firstAuthorName(item) {
  const author = item.getCreatorsJSON().find(creator => creator.creatorType === "author");
  return author?.firstName && author.lastName ? author.firstName + " " + author.lastName : "";
}

function authorNames(item) {
  return item.getCreatorsJSON().filter(c=>c.creatorType === "author")
    .map(c=>c.name || [c.firstName,c.lastName].filter(Boolean).join(" ")).filter(Boolean);
}

async function getOpenAlexJSON(path) {
  const response = await Zotero.HTTP.request("GET", "https://api.openalex.org/" + path, {
    responseType: "json",
    successCodes: [200, 404],
    timeout: 4000,
    errorDelayMax: 0,
    anon: true
  });
  return response.status === 200 ? response.response : null;
}

async function lookupTitle(itemID, input, force = false) {
  const key = JSON.stringify(input);
  const cached = lookupCache.get(itemID);
  if (!force && cached?.key === key && cached.expires > Date.now()) return cached.title;

  let title = "", failed = false, reason = "";
  try {
    if (input.mode === "title") {
      const result = await titleLookup.find(input, getOpenAlexJSON, catalog);
      title = result.title; reason = result.reason;
    } else {title = await venue.findPublishedTitle(input, getOpenAlexJSON);}
  } catch (error) {
    failed = true;
    Zotero.debug("Venue Year Prefix: OpenAlex lookup failed: " + error.name);
  }
  // Saving the fallback prefix also emits a modify event.
  if (active) lookupCache.set(itemID, {key, title, failed, reason, expires: Date.now() + 15 * 60 * 1000});
  return title;
}


function autoEnabled() { return Zotero.Prefs.get(autoPref, true) !== false; }
function allowed(item) {
  return item && !item.deleted && item.isRegularItem() && item.libraryID === Zotero.Libraries.userLibraryID;
}
function manuallySet(item, data) {
  const label = Zotero.Prefs.get(manualPref + item.libraryID + "." + item.key, true);
  return !!label && lookup.splitTitle(data.title).prefix === label;
}
async function setManualLabel(items, input) {
  const pending = items.filter(allowed).map(item => ({item, old:item.getField("title"),
    result:lookup.manualTitle(item.getField("title"), input)}));
  if (!pending.length) throw new Error("请先选中论文条目。");
  let changed = 0;
  await Zotero.DB.executeTransaction(async () => {
    for (const row of pending) {
      if (row.item.getField("title") !== row.old) throw new Error("查询期间标题已改变，请重新选择后设置。");
      if (row.old !== row.result.title) {
        row.item.setField("title", row.result.title); await row.item.save(); changed++;
      }
    }
  });
  for (const row of pending) {
    Zotero.Prefs.set(manualPref + row.item.libraryID + "." + row.item.key, row.result.label, true);
    queuedItems.delete(row.item.id);
  }
  lastStatus = new Date().toLocaleString() + "\n手动设置：" + pending[0].result.label + "（" + pending.length + " 条，更新 " + changed + " 条）";
  refreshSidebarStatus();
  return {total:pending.length, changed, label:pending[0].result.label};
}


// Automatic arXiv lookup keeps the upstream route. Explicit lookup also searches by title.
async function updateItem(item, force = false) {
  const run = generation;
  if (!allowed(item)) return "条目不可编辑";
  const metadata = itemMetadata(item);
  if (manuallySet(item,metadata) || !lookup.splitTitle(metadata.title).replaceable)
    return "已保留正式或手动标注：" + metadata.title;
  const added = Zotero.Date.sqlToDate(item.dateAdded,true);
  if (!force && (!added || added.getTime() < activatedAt)) return "已跳过安装前的条目";
  const title = lookup.splitTitle(metadata.title).base;
  if (!title.trim()) return "标题为空，无法查询";
  let newTitle = venue.venueYearTitle({...metadata,title});
  const arxivID = arxivPrefix.test(newTitle) && venue.arxivLookupID(metadata);
  let didLookup = false, confirmedOnline = false, titleReason = "";
  if (arxivID && (force || autoEnabled())) {
    const firstAuthor = firstAuthorName(item);
    didLookup = true;
    const result = await lookupTitle(item.id,{id:arxivID,title,firstAuthor},force);
    confirmedOnline = !!result; newTitle = result || newTitle;
    if (!active || run !== generation || !allowed(item)
        || JSON.stringify(itemMetadata(item)) !== JSON.stringify(metadata)
        || firstAuthorName(item) !== firstAuthor || manuallySet(item,itemMetadata(item)))
      return "论文已修改，保留当前信息";
  }
  if (force && !confirmedOnline) {
    const authors = authorNames(item);
    lastStatus = "正在查询 OpenAlex（标题）：" + title; refreshSidebarStatus();
    didLookup = true;
    const result = await lookupTitle(item.id,{mode:"title",title,authors},true);
    titleReason = lookupCache.get(item.id)?.reason || "";
    if (!active || run !== generation || !allowed(item)
        || JSON.stringify(itemMetadata(item)) !== JSON.stringify(metadata)
        || JSON.stringify(authorNames(item)) !== JSON.stringify(authors)
        || manuallySet(item,itemMetadata(item))) return "论文已修改，保留当前信息";
    newTitle = result || newTitle;
  }
  if (!active || run !== generation) return "查询已停止";
  const published = newTitle && !arxivPrefix.test(newTitle);
  const failed = didLookup && lookupCache.get(item.id)?.failed;
  if (newTitle && newTitle !== metadata.title) {
    item.setField("title",newTitle); await item.saveTx();
    if (published) return "已更新：" + newTitle;
    return (failed ? "OpenAlex 查询暂时失败，保留预印本：" : (titleReason || "未查到可确认的正式发表版本") + "，保留预印本：") + newTitle;
  }
  if (failed) return "OpenAlex 查询暂时失败，请稍后重试：" + metadata.title;
  if (published) return "已确认：" + newTitle;
  if (didLookup) return (titleReason || "未查到可确认的正式发表版本") + "：" + metadata.title;
  if (!autoEnabled() && arxivID) return "自动查询已关闭：" + metadata.title;
  return "没有可更新的发表信息：" + metadata.title;
}
async function processItems() {
  processing = true;
  try {
    while (active && queuedItems.size) {
      const [id,force] = queuedItems.entries().next().value;
      queuedItems.delete(id);
      const batch = manualBatch?.ids.has(id) ? manualBatch : null;
      try {
        const item = await Zotero.Items.getAsync(id);
        lastStatus = "查询中：" + (allowed(item) ? item.getField("title") : id);
        refreshSidebarStatus();
        const message = await updateItem(item,force);
        if (active) lastStatus = new Date().toLocaleString() + "\n" + message;
      } catch(error) {
        Zotero.logError(error); lastStatus = "查询失败：" + error.message;
      } finally {
        if (batch && manualBatch === batch && batch.ids.delete(id)) batch.done++;
        refreshSidebarStatus();
      }
    }
  } finally {
    processing = false;
    if (active && queuedItems.size) schedule();
  }
}

function onMainWindowLoad({window: win}) {
  if (!win?.ZoteroPane || windows.has(win)) return;
  win.MozXULElement?.insertFTLIfNeeded("venue-year-prefix.ftl");
  removeLegacyMenus(win);
  windows.add(win);
}
function removeLegacyMenus(win) {
  for (const id of ["venue-year-prefix-auto", "venue-year-prefix-selected", "venue-year-prefix-manual", "venue-year-prefix-status"]) win.document.getElementById(id)?.remove();
}
function onMainWindowUnload({window: win}) {
  removeLegacyMenus(win);
  for (const [body] of sidebarViews) if (body.ownerDocument === win.document) sidebarViews.delete(body);
  windows.delete(win);
}
function setAutoEnabled(enabled) {
  Zotero.Prefs.set(autoPref,!!enabled,true);
  refreshSidebarStatus();
  // Automatic lookup follows the upstream add/modify workflow; it does not scan the library.
}
function queueSelectedLookup(items) {
  items = items.filter(allowed);
  if (!items.length) throw new Error("请先选中论文条目。");
  if (manualBatch?.ids.size) throw new Error("正在查询，请等待当前批次完成。");
  manualBatch = {ids:new Set(items.map(item => item.id)),total:items.length,done:0};
  const background = [...queuedItems]; queuedItems.clear();
  for (const item of items) queuedItems.set(item.id,true);
  for (const [id,force] of background) if (!queuedItems.has(id)) queuedItems.set(id,force);
  lastStatus = "等待查询：" + items.length + " 条论文";
  refreshSidebarStatus(); schedule();
}
function refreshSidebarStatus() {
  const batch = manualBatch ? "本次查询：" + manualBatch.done + "/" + manualBatch.total + "\n" : "";
  for (const view of sidebarViews.values()) {
    view.auto.checked = autoEnabled();
    view.query.disabled = !view.editable || !!manualBatch?.ids.size;
    view.status.textContent = batch + lastStatus + "\n等待查询：" + queuedItems.size + " 条";
  }
}


function registerSidebar(rootURI) {
  if (!Zotero.ItemPaneManager) return;
  const {L10nRegistry, L10nFileSource} = Zotero.getMainWindow() || Services.appShell.hiddenDOMWindow;
  localeRegistry = L10nRegistry.getInstance();
  localeRegistry.registerSources([new L10nFileSource("venue-year-prefix", "app", ["en-US", "zh-CN"], rootURI + "locale/{locale}/")]);
  sectionID = Zotero.ItemPaneManager.registerSection({
    paneID: "venue-year-prefix", pluginID: "venue-year-prefix@local.zotero",
    header: {l10nID:"venue-year-prefix-section", icon:rootURI + "venue.svg"},
    sidenav: {l10nID:"venue-year-prefix-section", icon:rootURI + "venue.svg"},
    onInit: ({doc}) => doc.l10n?.addResourceIds(["venue-year-prefix.ftl"]),
    onDestroy: ({body}) => sidebarViews.delete(body),
    onItemChange: ({item, setEnabled}) => setEnabled(!!allowed(item)),
    onRender: renderSidebar
  });
  if (!sectionID) throw new Error("Unable to register publication sidebar");
}

function renderSidebar({doc, body, item, editable, tabType}) {
  if (!allowed(item)) {sidebarViews.delete(body);body.replaceChildren(); return;}
  // Repeated renders must not erase a draft for the same, unchanged item.
  let title = item.getField("title");
  if (body._venueItem === item.id && body._venueTitle === title && body._venueEditable === editable && body.childNodes.length) return;
  body._venueEditable = editable;
  body._venueItem = item.id; body._venueTitle = title;
  const make = tag => doc.createElementNS("http://www.w3.org/1999/xhtml", tag);
  const form = make("form");
  form.style.cssText = "display:grid;gap:10px;padding:8px 12px;min-width:0;";
  const prefix = lookup.splitTitle(title).prefix || "";
  const parts = /^(.*?)\s+((?:19|20)\d{2})(.*)$/.exec(prefix);
  function field(labelText, value, placeholder) {
    const label = make("label"), text = make("span"), input = make("input");
    label.style.cssText = "display:grid;gap:5px;";
    text.textContent = labelText; input.type = "text"; input.value = value;
    input.placeholder = placeholder; input.setAttribute("aria-label",labelText);
    input.style.cssText = "box-sizing:border-box;width:100%;min-width:0;padding:6px 8px;font:inherit;color:inherit;background:var(--material-background);border:1px solid var(--fill-quinary);border-radius:5px;";
    input.disabled = !editable;
    label.append(text,input); form.append(label); return input;
  }
  const venue = field("会议 / 期刊", parts ? (parts[1] + parts[3]).trim() : "", "输入会议或期刊名称");
  const year = field("年份", parts?.[2] || "", "例如 2026");
  year.inputMode = "numeric"; year.maxLength = 4;
  const preview = make("div"), status = make("div"), apply = make("button");
  preview.style.cssText = "overflow-wrap:anywhere;opacity:.8;";
  status.setAttribute("role","status"); status.setAttribute("aria-live","polite");
  apply.type = "submit"; apply.textContent = "应用"; apply.disabled = !editable;
  apply.style.cssText = "justify-self:start;padding:5px 18px;font:inherit;";
  const showPreview = () => {preview.textContent = venue.value.trim() && year.value.trim() ? "前缀预览：[" + venue.value.trim() + " " + year.value.trim() + "]" : "填写会议/期刊和年份后应用。";};
  attachVenueSuggestions({make, venue, catalog, onChoose:showPreview, id:"venue-suggest-" + item.id});
  venue.addEventListener("input",showPreview); year.addEventListener("input",showPreview); showPreview();
  form.append(preview,apply,status);
  form.addEventListener("submit",async event => {
    event.preventDefault();
    if (!active || !editable || apply.disabled) return;
    if (item.getField("title") !== title) {status.textContent="论文已更新，请重新选择后设置。";return;}
    apply.disabled = true;
    try {
      if (!venue.value.trim()) throw new Error("请填写会议或期刊。");
      if (!/^(19|20)\d{2}$/.test(year.value.trim())) throw new Error("年份请填写四位数字，例如 2026。");
      const result = await setManualLabel([item],venue.value.trim() + " " + year.value.trim());
      title = item.getField("title"); body._venueTitle = title;
      status.textContent = "已保存 [" + result.label + "]，自动查询会保留此标注。";
    } catch (error) {status.textContent = error.message;}
    finally {apply.disabled = !editable;}
  });
  const controls = make("div"), autoLabel = make("label"), auto = make("input"), autoText = make("span"), query = make("button"), queryStatus = make("div");
  controls.style.cssText = "display:grid;gap:10px;padding:12px;border-top:1px solid var(--fill-quinary);";
  autoLabel.style.cssText = "display:flex;align-items:center;gap:6px;";
  auto.type="checkbox"; auto.checked=autoEnabled(); auto.setAttribute("aria-label","自动查询正式发表信息");
  autoText.textContent="自动查询正式发表信息"; autoLabel.append(auto,autoText);
  auto.addEventListener("change",()=>setAutoEnabled(auto.checked));
  query.type="button";query.textContent="查询选中论文的正式发表版本";
  query.style.cssText="padding:6px 8px;font:inherit;white-space:normal;";
  query.addEventListener("click",()=>{
    if (!active || !editable) return;
    try {
      const win = doc.defaultView;
      const selected = tabType === "reader" ? [item] : win.ZoteroPane?.getSelectedItems?.() || [];
      queueSelectedLookup(selected.length ? selected : [item]);
    } catch(error) {queryStatus.textContent=error.message;}
  });
  queryStatus.style.cssText="white-space:pre-wrap;overflow-wrap:anywhere;font-size:11px;opacity:.8;";
  queryStatus.setAttribute("role","status");queryStatus.setAttribute("aria-live","polite");
  controls.append(autoLabel,query,queryStatus);
  body.replaceChildren(form,controls);
  sidebarViews.set(body,{auto,query,status:queryStatus,editable}); refreshSidebarStatus();
}


function attachVenueSuggestions({make, venue, catalog, onChoose, id}) {
  const list = make("div"), hint = make("small");
  list.id = id; list.setAttribute("role","listbox"); list.hidden = true;
  list.style.cssText = "max-height:240px;overflow-y:auto;border:1px solid var(--fill-quinary);border-radius:5px;background:var(--material-background);";
  hint.textContent = "候选来自 CCF 2026 目录";
  hint.style.cssText = "opacity:.65;font-size:11px;";
  // Keep suggestions next to the venue field, without changing the form order.
  venue.parentNode.append(list,hint);
  venue.setAttribute("role","combobox"); venue.setAttribute("aria-autocomplete","list");
  venue.setAttribute("aria-controls",id); venue.setAttribute("aria-expanded","false");
  venue.setAttribute("autocomplete","off");
  let matches = [], selected = -1, options = [];
  function close() {
    list.hidden = true; selected = -1;
    venue.setAttribute("aria-expanded","false"); venue.removeAttribute("aria-activedescendant");
  }
  function select(index) {
    selected = index;
    options.forEach((option,i) => {
      option.setAttribute("aria-selected",String(i===index));
      option.style.background = i===index ? "var(--fill-quaternary)" : "transparent";
    });
    if (index >= 0) {
      venue.setAttribute("aria-activedescendant",options[index].id);
      options[index].scrollIntoView?.({block:"nearest"});
    }
  }
  function choose(index) {
    if (!matches[index]) return;
    venue.value = matches[index].value; close(); onChoose(); venue.focus();
  }
  function open() {
    matches = catalog.search(venue.value); selected = -1;
    options = matches.map((row,i) => {
      const option = make("div"), title = make("div"), detail = make("div");
      option.id = id + "-" + i; option.setAttribute("role","option");
      option.setAttribute("aria-selected","false");
      option.style.cssText = "padding:7px 8px;cursor:pointer;overflow-wrap:anywhere;";
      title.textContent = row.value + " · CCF " + row.rank + " · " + row.kind;
      detail.textContent = row.name; detail.style.cssText = "font-size:11px;opacity:.7;";
      option.append(title,detail);
      option.addEventListener("mousedown",event=>event.preventDefault());
      option.addEventListener("mouseenter",()=>select(i));
      option.addEventListener("click",()=>choose(i));
      return option;
    });
    list.replaceChildren(...options); list.hidden = !matches.length;
    venue.setAttribute("aria-expanded",String(!!matches.length)); venue.removeAttribute("aria-activedescendant");
  }
  venue.addEventListener("input",open);
  venue.addEventListener("keydown",event => {
    if (event.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault(); if (list.hidden) open(); if (!matches.length) return;
      select(selected < 0 ? (event.key === "ArrowDown" ? 0 : matches.length - 1) : (selected + (event.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length);
    } else if (event.key === "Enter" && !list.hidden && matches.length) {
      event.preventDefault(); choose(selected < 0 ? 0 : selected);
    } else if (event.key === "Escape") {event.preventDefault(); close();}
  });
  venue.addEventListener("blur",close);
}
