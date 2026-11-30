const { strict: assert } = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const directory = path.join(__dirname, '..', 'addon');
const load = (name, globals = {}) => vm.runInNewContext(fs.readFileSync(path.join(directory, name), 'utf8'), globals);
const formatter = {};
load('venue.js', formatter);
const rename = input => formatter.venueYearTitle({title:'Paper', ...input});

for (const [input, expected] of [
  [{type:'conferencePaper', doi:'10.18653/v1/2025.acl-long.4242', date:'2026'}, '[ACL 2025] Paper'],
  [{url:'https://aclanthology.org/2026.findings-emnlp.4242.pdf'}, '[EMNLP 2026 Findings] Paper'],
  [{type:'conferencePaper', proceedings:'Proceedings of the European Chapter of the Association for Computational Linguistics (Volume 4: Student Research Workshop)', date:'2026-03'}, '[EACL 2026 SRW] Paper'],
  [{type:'conferencePaper', proceedings:'Findings of the Association for Computational Linguistics: EMNLP 2026', conference:'Findings 2026'}, '[EMNLP 2026 Findings] Paper'],
  [{type:'conferencePaper', conference:'2026 ACM Symposium on Cloud Computing'}, '[ACM Symposium on Cloud Computing 2026] Paper'],
  [{type:'conferencePaper', proceedings:'Proceedings of the 43rd International Conference on Machine Learning', date:'2026-07'}, '[ICML 2026] Paper'],
  [{type:'journalArticle', publication:'International Conference on Learning Representations', date:'2026'}, '[ICLR 2026] Paper'],
  [{type:'conferencePaper', conference:'ICLR 2026 Workshop', date:'2026'}, '[ICLR 2026 Workshop] Paper'],
  [{type:'journalArticle', publication:'IEEE Transactions on Pattern Analysis and Machine Intelligence', date:'2026'}, ''],
  [{type:'conferencePaper', conference:'ICLR 2027 Submission', url:'https://openreview.net/forum?id=example'}, ''],
  [{type:'conferencePaper', conference:'ICLR 2027 Submission', url:'https://arxiv.org/abs/2611.42424'}, '[arXiv 2026] Paper'],
  [{type:'preprint', archive:'arXiv', url:'https://arxiv.org/pdf/2511.42424v2.pdf', date:'2026'}, '[arXiv 2025] Paper'],
  [{type:'preprint', doi:'10.48550/arXiv.2609.42424'}, '[arXiv 2026] Paper'],
  [{type:'preprint', archive:'arXiv', date:'2026'}, '[arXiv 2026] Paper'],
  [{type:'preprint', title:'[arXiv 2026] Paper', doi:'10.18653/v1/2025.acl-long.4242'}, ''],
  [{type:'conferencePaper', title:'【ACL 2025】 Paper', conference:'ACL 2025'}, ''],
  [{type:'conferencePaper', conference:'ICLR'}, ''],
  [{type:'conferencePaper', conference:'ICLR 2026', title:''}, ''],
]) assert.equal(rename(input), expected, JSON.stringify(input));

const prefs = new Map();
const items = new Map();
let observer;
let registration;
let timerId = 0;
const timers = new Map();
const saves = [];
const errors = [];
function makeItem(id, {past = false, libraryID = 1, regular = true, deleted = false, conferenceName = 'ACL 2025'} = {}) {
  return {
    itemTypeID: 1, dateAdded: new Date(Date.now() + (past ? -5000 : 1000)), libraryID, deleted,
    fields: {title: 'Paper ' + id, date: '2025', conferenceName},
    isRegularItem() { return regular; },
    getField(name) { return this.fields[name]; },
    setField(name, value) { this.fields[name] = value; },
    async saveTx() { saves.push(id); observer.notify('modify', 'item', [id]); }
  };
}
const bootstrap = {
  Services: {scriptloader: {loadSubScript(file, globals) { load(file, globals); }}},
  Zotero: {
    Prefs: {get: key => prefs.get(key), set: (key, value) => prefs.set(key, value)},
    Notifier: {
      registerObserver: (value, types, name) => { observer = value; registration = {types, name}; return 'mock'; },
      unregisterObserver: id => { assert.equal(id, 'mock'); observer = undefined; }
    },
    Libraries: {userLibraryID: 1},
    Items: {getAsync: async id => items.get(id)},
    Date: {sqlToDate: date => date},
    ItemTypes: {getName: () => 'conferencePaper'},
    logError: error => errors.push(error)
  },
  setTimeout(fn) { timers.set(++timerId, fn); return timerId; },
  clearTimeout(id) { timers.delete(id); }
};
load('bootstrap.js', bootstrap);
(async () => {
  bootstrap.startup({rootURI:''});
  assert.equal(registration.name, 'venue-year-prefix');
  for (const [id, options] of [[1, {}], [2, {past:true}], [3, {libraryID:2}], [4, {regular:false}], [5, {deleted:true}], [6, {conferenceName:''}]]) {
    items.set(id, makeItem(id, options));
  }
  const drainTimers = async () => {
    while (timers.size) {
      const [key, fn] = timers.entries().next().value;
      timers.delete(key);
      await fn();
      await new Promise(resolve => setImmediate(resolve));
    }
  };
  observer.notify('add', 'item', [1, 1, 2, 3, 4, 5, 6]);
  await drainTimers();
  assert.deepEqual(saves, [1]);
  assert.equal(items.get(1).fields.title, '[ACL 2025] Paper 1');
  items.get(6).fields.conferenceName = 'ICLR 2025';
  observer.notify('modify', 'item', [6]);
  await drainTimers();
  assert.deepEqual(saves, [1, 6]);
  assert.equal(items.get(6).fields.title, '[ICLR 2025] Paper 6');
  observer.notify('modify', 'item', [1]);
  bootstrap.shutdown();
  assert.equal(observer, undefined);
  assert.equal(timers.size, 0);
  assert.deepEqual(errors, []);
  console.log('18 formatter cases passed. Observer tests passed for imports, deferred metadata, repeats, group items, older items, and shutdown.');
})().catch(error => { console.error(error); process.exitCode = 1; });
