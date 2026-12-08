"use strict";

function arxivReference({doi, url, extra, archiveID = ""}) {
  return (doi.trim().match(/^(?:https?:\/\/doi\.org\/)?10\.48550\/arxiv\.(\S+)$/i)
    || url.trim().match(/^https?:\/\/(?:www\.)?arxiv\.org\/(?:abs|pdf|html)\/([^?#]+)/i)
    || archiveID.match(/^\s*arxiv:\s*(\S+)/i)
    || extra.match(/^\s*arxiv:\s*(\S+)/im))?.[1] || "";
}

function arxivLookupID(metadata) {
  const id = arxivReference(metadata).replace(/(?:v\d+)?(?:\.pdf)?$/i, "").toLowerCase();
  return /^(?:\d{2}(?:0[1-9]|1[0-2])\.\d{4,5}|[a-z][a-z.-]*\/\d{7})$/.test(id) ? id : "";
}

var venueYearTitle = (() => {
  const yearPattern = /\b(?:19|20)\d{2}\b/;
  const prefixPattern = /^\s*[\[【［][^\]】］\r\n]*\b(?:19|20)\d{2}\b[^\]】］\r\n]*[\]】］]/;
  const nonPublication = /\b(?:under review|submi(?:tted|ssion)|withdrawn|rejected|preprint)\b|投稿|在审|撤稿/i;
  const aclVenues = { acl: "ACL", emnlp: "EMNLP", eacl: "EACL", naacl: "NAACL", aacl: "AACL", coling: "COLING" };
  const wellKnown = [
    [/\b(?:EMNLP|Empirical Methods in Natural Language Processing)\b/i, "EMNLP"],
    [/\b(?:EACL|European Chapter of the Association for Computational Linguistics)\b/i, "EACL"],
    [/\b(?:NAACL|North American Chapter of the Association for Computational Linguistics)\b/i, "NAACL"],
    [/\b(?:AACL|Asia[- ]Pacific Chapter of the Association for Computational Linguistics)\b/i, "AACL"],
    [/\b(?:ACL|Annual Meeting of the Association for Computational Linguistics)\b/i, "ACL"],
    [/\b(?:COLING|International Conference on Computational Linguistics)\b/i, "COLING"],
    [/\b(?:ICLR|International Conference on Learning Representations)\b/i, "ICLR"],
    [/\b(?:ICML|International Conference on Machine Learning)\b/i, "ICML"],
    [/\b(?:NeurIPS|NIPS|(?:Advances in )?Neural Information Processing Systems)\b/i, "NeurIPS"],
    [/\b(?:IJCAI|International Joint Conference on Artificial Intelligence)\b/i, "IJCAI"],
    [/\b(?:AAAI|AAAI Conference on Artificial Intelligence)\b/i, "AAAI"],
    [/\b(?:CVPR|Conference on Computer Vision and Pattern Recognition)\b/i, "CVPR"],
    [/\b(?:ICCV|International Conference on Computer Vision)\b/i, "ICCV"],
    [/\b(?:ECCV|European Conference on Computer Vision)\b/i, "ECCV"],
    [/\b(?:SIGIR|SIGKDD|KDD|The Web Conference|WWW|WSDM|RecSys|CHI|UAI|AISTATS|Interspeech|ICASSP|ACM Multimedia)\b/i, null]
  ];

  function aclVenue(identifier) {
    if (!identifier) return null;
    const slug = /^(20\d{2})\.(?:(findings)-)?(acl|emnlp|eacl|naacl|aacl|coling)(?:-([a-z][\w-]*))?\.\d+$/i.exec(identifier);
    if (slug) {
      const [, year, findings, name, track] = slug;
      const label = findings ? " Findings" : track?.toLowerCase() === "srw" ? " SRW" : "";
      return aclVenues[name.toLowerCase()] + " " + year + label;
    }
    // Before 2020 the anthology used identifiers like P19-1001 and D19-1001.
    const legacy = /^([PDENCA])(\d{2})-\d{4}$/.exec(identifier);
    if (!legacy) return null;
    const labels = { P: "ACL", D: "EMNLP", E: "EACL", N: "NAACL", C: "COLING", A: "ANLP" };
    const year = Number(legacy[2]);
    return labels[legacy[1]] + " " + (year >= 60 ? 1900 + year : 2000 + year);
  }

  function publishedIdentifier(doi, url) {
    const aclDOI = /^(?:https?:\/\/doi\.org\/)?10\.18653\/(?:v1\/)?([^/\s]+)$/i.exec(doi);
    const aclURL = /^https?:\/\/(?:www\.)?aclanthology\.org\/(?:anthology\/)?([^/?#]+)(?:[/?#]|$)/i.exec(url);
    const anthology = aclVenue((aclDOI?.[1] || aclURL?.[1] || "").replace(/\.pdf$/i, ""));
    if (anthology) return anthology;
    const ijcai = /^(?:https?:\/\/doi\.org\/)?10\.24963\/ijcai\.(20\d{2})\/\d+$/i.exec(doi)
      || /^https?:\/\/(?:www\.)?ijcai\.org\/proceedings\/(20\d{2})\/\d+(?:[/?#.]|$)/i.exec(url);
    return ijcai ? "IJCAI " + ijcai[1] : "";
  }

  function namedConference(value, date, allowUnmapped) {
    if (!value || nonPublication.test(value)) return "";
    const year = value.match(yearPattern)?.[0] || date.match(yearPattern)?.[0];
    if (!year) return "";
    for (const [pattern, preferred] of wellKnown) {
      const match = value.match(pattern);
      if (!match) continue;
      const venue = preferred || match[0];
      let track = "";
      if (/\bfindings\b/i.test(value)) track = " Findings";
      else if (/\b(?:student research workshop|srw)\b/i.test(value)) track = " SRW";
      else if (/\bworkshop\b/i.test(value)) track = " Workshop";
      return venue + " " + year + track;
    }
    if (!allowUnmapped || /^(?:findings|proceedings|conference|workshop|unknown|openreview)(?:\s+\d{4})?$/i.test(value)) return "";
    const venue = value
      .replace(/^proceedings of\s+(?:the\s+)?/i, "")
      .replace(/\(\s*(?:19|20)\d{2}\s*\)/g, "")
      .replace(yearPattern, "")
      .replace(/[\s,–—:-]+$/g, "")
      .replace(/^[\s,–—:-]+/g, "")
      .replace(/\s+/g, " ");
    return venue && !/[\[\]【】]/.test(venue) ? venue + " " + year : "";
  }

  function arxivLabel({archive, repository, publication, doi, url, extra, archiveID, date}) {
    const identifier = arxivReference({doi, url, extra, archiveID});
    const archiveNamed = [archive, repository, publication].some(value => /^arxiv(?:\.org)?$/i.test(value));
    if (!identifier && !archiveNamed) return "";
    const numeric = /^(\d{2})(?:0[1-9]|1[0-2])\.\d{4,5}(?:v\d+)?(?:\.pdf)?$/i.exec(identifier || "");
    const year = numeric ? "20" + numeric[1] : date.match(yearPattern)?.[0];
    return year ? "arXiv " + year : "";
  }

  return function ({title = "", type = "", date = "", conference = "", proceedings = "", publication = "",
                    doi = "", url = "", archive = "", archiveID = "", repository = "", extra = ""}) {
    if (!title.trim() || prefixPattern.test(title)) return "";
    const conferencePaper = type === "conferencePaper";
    const namedProceedings = /\b(?:proceedings of|findings of|international conference on|advances in neural information processing systems)\b/i;
    const published = publishedIdentifier(doi.trim(), url.trim())
      || (conferencePaper && (
        namedConference(proceedings.trim(), date, false)
        || namedConference(conference.trim(), date, true)
        || namedConference(proceedings.trim(), date, /^proceedings of\b/i.test(proceedings))
        || namedConference(publication.trim(), date, false)
      ))
      || (type === "journalArticle" && namedProceedings.test(publication) && namedConference(publication.trim(), date, false));
    const label = published || arxivLabel({archive, repository, publication, doi, url, extra, archiveID, date});
    return label ? "[" + label + "] " + title : "";
  };
})();

function normalizedWords(value) {
  return (typeof value === "string" ? value : "").normalize("NFKD").replace(/\p{M}/gu, "")
    .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function firstAuthorNames(work) {
  const first = work?.authorships?.[0];
  return [first?.raw_author_name, first?.author?.display_name].filter(name => typeof name === "string")
    .map(name => normalizedWords(name.split(",").reverse().join(" ")));
}

function formatPublishedWork(work, title) {
  const location = work?.primary_location;
  if (location?.version !== "publishedVersion" || location.source?.type !== "conference"
      || !Number.isInteger(work.publication_year)) return "";
  // shortcut: inspect only the primary source, expand if OpenAlex lists conferences as secondary sources.
  return venueYearTitle({
    title,
    type: "conferencePaper",
    date: String(work.publication_year),
    conference: location.source.display_name || "",
    doi: location.doi || "",
    url: location.landing_page_url || ""
  });
}

async function findPublishedTitle({id, title, firstAuthor}, getJSON) {
  const fields = "title,publication_year,primary_location,authorships";
  const work = await getJSON("works/doi:10.48550/arxiv." + id + "?select=" + fields);
  const publishedTitle = formatPublishedWork(work, title);
  if (publishedTitle) return publishedTitle;

  const searchTitle = normalizedWords(work?.title || title);
  const authorNames = new Set([normalizedWords(firstAuthor), ...firstAuthorNames(work)].filter(Boolean));
  if (!searchTitle || !authorNames.size) return "";

  const response = await getJSON("works?filter=type:conference-paper&per_page=8&select=" + fields
    + "&search=" + encodeURIComponent(searchTitle));
  const matches = new Set();
  for (const candidate of Array.isArray(response?.results) ? response.results : []) {
    if (normalizedWords(candidate?.title) !== searchTitle
        || !firstAuthorNames(candidate).some(name => authorNames.has(name))) continue;
    const candidateTitle = formatPublishedWork(candidate, title);
    if (candidateTitle) matches.add(candidateTitle);
  }
  return matches.size === 1 ? matches.values().next().value : "";
}
