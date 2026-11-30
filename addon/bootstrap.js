"use strict";

const activationPref = "extensions.venueYearPrefix.activatedAt";
const queuedItems = new Set();
let observerID;
let timer;
let processing = false;
let active = false;
let activatedAt;
let formatTitle;

function install() {}

function startup({ rootURI }) {
  const venue = {};
  Services.scriptloader.loadSubScript(rootURI + "venue.js", venue, "UTF-8");
  formatTitle = venue.venueYearTitle;
  if (typeof formatTitle !== "function") throw new Error("Venue Year Prefix could not load its formatter");

  activatedAt = Number(Zotero.Prefs.get(activationPref, true));
  if (!Number.isFinite(activatedAt) || activatedAt <= 0) {
    // Zotero dateAdded has second precision.
    activatedAt = Math.floor(Date.now() / 1000) * 1000;
    Zotero.Prefs.set(activationPref, String(activatedAt), true);
  }
  active = true;
  observerID = Zotero.Notifier.registerObserver({
    notify(event, type, ids) {
      if (!active || type !== "item" || (event !== "add" && event !== "modify")) return;
      for (const id of ids) queuedItems.add(id);
      schedule();
    }
  }, ["item"], "venue-year-prefix");
}

function shutdown() {
  active = false;
  if (observerID) Zotero.Notifier.unregisterObserver(observerID);
  observerID = undefined;
  if (timer !== undefined) clearTimeout(timer);
  timer = undefined;
  queuedItems.clear();
}

function uninstall() {}

function schedule() {
  if (processing || timer !== undefined) return;
  // Notifier callbacks can run while an item transaction is finishing.
  timer = setTimeout(() => {
    timer = undefined;
    processItems().catch(error => Zotero.logError(error));
  }, 125);
}

async function processItems() {
  processing = true;
  try {
    const ids = [...queuedItems];
    queuedItems.clear();
    for (const id of ids) {
      if (!active) return;
      try {
        const item = await Zotero.Items.getAsync(id);
        if (!active || !item || item.deleted || !item.isRegularItem()
            || item.libraryID !== Zotero.Libraries.userLibraryID) continue;

        const added = Zotero.Date.sqlToDate(item.dateAdded, true);
        if (!added || added.getTime() < activatedAt) continue;

        const field = name => item.getField(name) || "";
        const newTitle = formatTitle({
          title: field("title"),
          type: Zotero.ItemTypes.getName(item.itemTypeID),
          date: field("date"),
          conference: field("conferenceName"),
          proceedings: field("proceedingsTitle"),
          publication: field("publicationTitle"),
          doi: field("DOI"),
          url: field("url"),
          archive: field("archive"),
          repository: field("repository"),
          extra: field("extra")
        });
        if (newTitle) {
          item.setField("title", newTitle);
          await item.saveTx();
        }
      } catch (error) {
        Zotero.logError(error);
      }
    }
  } finally {
    processing = false;
    if (active && queuedItems.size) schedule();
  }
}
