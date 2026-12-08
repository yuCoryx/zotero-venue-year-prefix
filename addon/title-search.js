"use strict";

// Explicit, identifier-free OpenAlex search. Keep the v1.1.0 module unchanged.
var TitleSearch = (() => {
  const normalize = value => normalizedWords(value);
  const person = value => normalize(String(value || "").split(",").reverse().join(" "));
  function authorMatches(names, candidate) {
    // A surname alone is not enough to distinguish papers with identical titles.
    const expected = names.map(person).filter(name=>name.includes(" "));
    const actual = (candidate.authorships || []).flatMap(row=>[row.raw_author_name,row.author?.display_name])
      .filter(Boolean).map(person);
    return expected.some(name=>actual.includes(name));
  }
  function publishedTitle(work,title,catalog) {
    const location = work.primary_location;
    if (location?.version !== "publishedVersion" || !Number.isInteger(work.publication_year)
        || work.publication_year < 1900 || work.publication_year > 2099) return "";
    if (location.source?.type === "conference") return formatPublishedWork(work,title);
    if (location.source?.type !== "journal") return "";
    const name = (location.source.display_name || "").trim();
    if (!name || /[\[\]【】\r\n]/.test(name) || /^arxiv(?:\.org)?$/i.test(name)) return "";
    // A few proceedings are represented as journals in OpenAlex.
    const proceedings = venueYearTitle({title,type:"journalArticle",publication:name,date:String(work.publication_year)});
    if (proceedings) return proceedings;
    const exact = catalog.search(name,1000).filter(row=>row.kind === "期刊" && normalize(row.name) === normalize(name));
    const labels = new Set(exact.map(row=>row.value));
    const label = labels.size === 1 ? [...labels][0] : name;
    return "[" + label + " " + work.publication_year + "] " + title;
  }
  async function find({title,authors = []},getJSON,catalog) {
    const query = normalize(title);
    if (!query) return {title:"",reason:"标题为空，无法查询"};
    // Do not filter by work type: OpenAlex also indexes proceedings as articles.
    const response = await getJSON("works?per_page=20&select=title,publication_year,primary_location,authorships&search=" + encodeURIComponent(query));
    if (!authors.map(person).some(name=>name.includes(" ")))
      return {title:"",reason:"已按标题查询，缺少可核对的完整作者姓名，未自动修改"};
    const matches = new Set();
    for (const work of Array.isArray(response?.results) ? response.results : []) {
      if (normalize(work?.title) !== query || !authorMatches(authors,work)) continue;
      const result = publishedTitle(work,title,catalog);
      if (result) matches.add(result);
    }
    if (matches.size > 1) return {title:"",reason:"已按标题查询，存在多个冲突的发表记录，未自动修改"};
    return matches.size === 1 ? {title:[...matches][0],reason:""} : {title:"",reason:"已按标题查询，未找到标题与作者一致的正式发表记录"};
  }
  return {find};
})();
