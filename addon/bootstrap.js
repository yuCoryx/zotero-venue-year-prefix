"use strict";

const activationPref = "extensions.venueYearPrefix.activatedAt";
const arxivPrefix = /^\s*\[arXiv (?:19|20)\d{2}\]\s*/i;
const queuedItems = new Set();
const lookupCache = new Map();
let observerID;
let timer;
let processing = false;
let active = false;
let activatedAt;
let venue;

function install() {}

function startup({ rootURI }) {
  venue = {};
  Services.scriptloader.loadSubScript(rootURI + "venue.js", venue, "UTF-8");
  if (typeof venue.venueYearTitle !== "function") throw new Error("Venue Year Prefix could not load its formatter");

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
  lookupCache.clear();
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

async function lookupTitle(itemID, input) {
  const key = JSON.stringify(input);
  const cached = lookupCache.get(itemID);
  if (cached?.key === key && cached.expires > Date.now()) return cached.title;

  let title = "";
  try {
    title = await venue.findPublishedTitle(input, getOpenAlexJSON);
  } catch (error) {
    Zotero.debug("Venue Year Prefix: OpenAlex lookup failed: " + error.name);
  }
  // Saving the fallback prefix also emits a modify event.
  if (active) lookupCache.set(itemID, {key, title, expires: Date.now() + 15 * 60 * 1000});
  return title;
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

        const metadata = itemMetadata(item);
        const title = metadata.title.replace(arxivPrefix, "");
        let newTitle = venue.venueYearTitle({...metadata, title});
        const arxivID = arxivPrefix.test(newTitle) && venue.arxivLookupID(metadata);
        if (arxivID) {
          const firstAuthor = firstAuthorName(item);
          newTitle = await lookupTitle(id, {id: arxivID, title, firstAuthor}) || newTitle;
          if (!active || item.deleted || JSON.stringify(itemMetadata(item)) !== JSON.stringify(metadata)
              || firstAuthorName(item) !== firstAuthor) continue;
        }
        if (newTitle && newTitle !== metadata.title) {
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
