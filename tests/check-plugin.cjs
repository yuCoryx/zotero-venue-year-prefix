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
  [{type:'preprint', archiveID:'arXiv:2609.42424'}, '[arXiv 2026] Paper'],
  [{type:'preprint', archive:'arXiv', date:'2026'}, '[arXiv 2026] Paper'],
  [{type:'preprint', title:'[arXiv 2026] Paper', doi:'10.18653/v1/2025.acl-long.4242'}, ''],
  [{type:'conferencePaper', title:'【ACL 2025】 Paper', conference:'ACL 2025'}, ''],
  [{type:'conferencePaper', conference:'ICLR'}, ''],
  [{type:'conferencePaper', conference:'ICLR 2026', title:''}, ''],
]) assert.equal(rename(input), expected, JSON.stringify(input));

assert.equal(formatter.arxivLookupID({doi:'', url:'https://arxiv.org/pdf/2106.09685v2.pdf', extra:''}), '2106.09685');
assert.equal(formatter.arxivLookupID({doi:'', url:'', extra:'arXiv: hep-th/9901001v2'}), 'hep-th/9901001');
assert.equal(formatter.arxivLookupID({doi:'', url:'https://arxiv.org/abs/other', extra:''}), '');

function conferenceWork(title, firstAuthor, venue, year, version = 'publishedVersion') {
  return {
    title,
    publication_year: year,
    authorships: [{raw_author_name: firstAuthor}],
    primary_location: {version, source: {display_name: venue, type: 'conference'}}
  };
}

async function checkOnlineSearch() {
  const paper = {id:'2106.09685', title:'LoRA: Low-Rank Adaptation', firstAuthor:'Edward J. Hu'};
  const iclr = conferenceWork(paper.title, 'Hu, Edward J.', 'ICLR', 2022);
  const paths = [];
  const search = results => formatter.findPublishedTitle(paper, async path => {
    paths.push(path);
    return path.startsWith('works?') ? {results} : null;
  });
  assert.equal(await search([
    conferenceWork(paper.title, 'Someone Else', 'ICML', 2023),
    conferenceWork(paper.title, 'Hu, Edward J.', 'ICML', 2023, 'submittedVersion'),
    conferenceWork(paper.title + ' for another task', 'Hu, Edward J.', 'ICML', 2023),
    {...iclr, title:'LoRA - Low Rank Adaptation.'}
  ]), '[ICLR 2022] ' + paper.title);
  assert.match(paths[0], /^works\/doi:10\.48550\/arxiv\.2106\.09685\?/);
  assert.match(paths[1], /search=lora%20low%20rank%20adaptation$/);
  assert.equal(await search([iclr, conferenceWork(paper.title, 'Hu, Edward J.', 'ICML', 2022)]), '');
  assert.equal(await search([]), '');
}

const prefs = new Map();
const items = new Map();
let observer;
let registration;
let timerId = 0;
const timers = new Map();
const saves = [];
const errors = [];
const requests = [];
function makeItem(id, {past = false, libraryID = 1, regular = true, deleted = false, conferenceName = 'ACL 2025'} = {}) {
  return {
    id, key: "KEY" + id, itemTypeID: 1, dateAdded: new Date(Date.now() + (past ? -5000 : 1000)), libraryID, deleted,
    fields: {title: 'Paper ' + id, date: '2025', conferenceName},
    isRegularItem() { return regular; },
    getCreatorsJSON() { return [{creatorType:'author', firstName:'Edward J.', lastName:'Hu'}]; },
    getField(name) { return this.fields[name]; },
    setField(name, value) { this.fields[name] = value; },
    async saveTx() { saves.push(id); observer.notify('modify', 'item', [id]); }
  };
}
const bootstrap = {
  Services: {scriptloader: {loadSubScript(file, globals) { load(file, globals); }}},
  Zotero: {
    getMainWindows: () => [],
    Prefs: {get: key => prefs.get(key), set: (key, value) => prefs.set(key, value)},
    Notifier: {
      registerObserver: (value, types, name) => { observer = value; registration = {types, name}; return 'mock'; },
      unregisterObserver: id => { assert.equal(id, 'mock'); observer = undefined; }
    },
    Libraries: {userLibraryID: 1},
    Items: {getAsync: async id => items.get(id)},
    Date: {sqlToDate: date => date},
    ItemTypes: {getName: () => 'conferencePaper'},
    HTTP: {async request(method, url, options) {
      assert.equal(method, 'GET');
      assert.equal(options.anon, true);
      requests.push(url);
      if (url.includes('2303.08774')) throw new Error('Offline');
      if (url.includes('2401.00001')) {
        Object.assign(items.get(11).fields, {title:'Edited while searching', conferenceName:'ACL 2024'});
        observer.notify('modify', 'item', [11]);
      }
      return {status:200, response: conferenceWork('LoRA', 'Edward J. Hu', 'ICLR', 2022)};
    }},
    logError: error => errors.push(error),
    debug() {}
  },
  setTimeout(fn) { timers.set(++timerId, fn); return timerId; },
  clearTimeout(id) { timers.delete(id); }
};
load('bootstrap.js', bootstrap);
(async () => {
  await checkOnlineSearch();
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
  assert.deepEqual(requests, []);

  for (const [id, title, arxivID, options] of [
    [7, '[arXiv 2021] LoRA', '2106.09685', {}],
    [8, 'GPT-4 Technical Report', '2303.08774', {}],
    [9, 'LoRA', '2106.09685', {past:true}],
    [10, 'LoRA', '2106.09685', {libraryID:2}]
  ]) {
    const item = makeItem(id, {conferenceName:'', ...options});
    Object.assign(item.fields, {title, url:'https://arxiv.org/abs/' + arxivID});
    items.set(id, item);
  }
  observer.notify('add', 'item', [7, 8, 9, 10]);
  await drainTimers();
  assert.equal(items.get(7).fields.title, '[ICLR 2022] LoRA');
  assert.equal(items.get(8).fields.title, '[arXiv 2023] GPT-4 Technical Report');
  assert.equal(items.get(8).fields.url, 'https://arxiv.org/abs/2303.08774');
  assert.deepEqual(saves, [1, 6, 7, 8]);
  assert.equal(requests.length, 2);

  const edited = makeItem(11, {conferenceName:''});
  edited.fields.archiveID = 'arXiv:2401.00001';
  items.set(11, edited);
  observer.notify('add', 'item', [11]);
  await drainTimers();
  assert.equal(edited.fields.title, '[ACL 2024] Edited while searching');
  assert.deepEqual(saves, [1, 6, 7, 8, 11]);
  assert.equal(requests.length, 3);

  observer.notify('modify', 'item', [1]);
  bootstrap.shutdown();
  assert.equal(observer, undefined);
  assert.equal(timers.size, 0);
  assert.deepEqual(errors, []);
  console.log('Formatter, OpenAlex matching, and Zotero observer checks passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });

