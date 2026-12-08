# 🦉 Zotero Venue Year Prefix

[![English](https://img.shields.io/badge/English-5945A8?style=for-the-badge)](README.md)
[![简体中文](https://img.shields.io/badge/%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-596477?style=for-the-badge)](README.zh-CN.md)

A Zotero 10.0.x add-on for venue/year title prefixes, OpenAlex publication lookup, and manual editing with offline CCF autocomplete.

## ✨ Example

![A Zotero DOI import showing the publisher's title and the same title saved with an EMNLP 2025 prefix.](docs/doi-import-example.png)

This example shows the result of importing a [paper from the EMNLP 2025 proceedings](https://aclanthology.org/2025.emnlp-industry.170/) by DOI.

- `Paper title` becomes `[ACL 2025] Paper title`
- An EMNLP Findings paper uses `[EMNLP 2026 Findings]`
- Importing [LoRA from arXiv](https://arxiv.org/abs/2106.09685) uses `[ICLR 2022]` when its conference record is found.
- An arXiv preprint without a confirmed conference match uses `[arXiv 2026]`.

## 📦 Install

1. Download `Zotero-Venue-Year-Prefix.xpi` from the [latest release](https://github.com/yuCoryx/zotero-venue-year-prefix/releases/latest).
2. In Zotero, open **Tools → Plugins → gear menu → Install Plugin From File…**.
3. Select the XPI. New entries in **My Library** are processed automatically.

## 🗓️ Sidebar

Select a paper and click the purple calendar icon (**会议与年份**) in the right item sidebar.

- Enter the conference/journal and year in separate fields, check the prefix preview, then click **应用** (Apply).
- Type a venue abbreviation or full name to search 681 conference/journal entries from the CCF 2026 catalogue. Use the mouse, or arrow keys and Enter, to choose a suggestion. The catalogue is bundled in the XPI and works offline; custom entries do not become new suggestions.
- Use the sidebar switch to control automatic arXiv lookup. Use **查询选中论文的正式发表版本** to explicitly query a selected paper, including older items without an arXiv ID, DOI or URL. In a PDF reader, the button targets the displayed paper.
- Read query progress and results inline. Manual labels and existing formal prefixes are preserved. No Tools menu entries are added.

## 🔎 How it works

- Reads conference and proceedings fields, dates, and identifiers already stored in Zotero. Recognizes common venues such as ACL, EMNLP, ICLR, ICML, NeurIPS, IJCAI, and AAAI.
- For an arXiv item without local conference metadata, queries [OpenAlex](https://help.openalex.org/api/) by arXiv ID. If the records are indexed separately, searches by paper title and checks the title and first author before using a published conference record.
- Explicit sidebar lookup also searches by title for conference or journal records, requiring a normalized exact title and a matching complete author name. Conflicting publication records or missing author names are reported without changing the title.
- The OpenAlex requests send the public arXiv ID and, if needed, the paper title. Author matching runs locally. If OpenAlex is unavailable or the match is inconclusive, the add-on uses the arXiv prefix.
- Checks regular items added to **My Library** after activation, on import and subsequent edits. A confirmed venue can replace an `[arXiv Year]` prefix. Other existing year prefixes are preserved.
- Saves the prefix in Zotero's **Title** field, so the title shown in citations and exports can include the prefix.

## Build and test

```sh
node tests/check-plugin.cjs
node tests/openalex.cjs
node tests/title-search.cjs
node tests/catalog.cjs
node tests/bootstrap.cjs
python3 scripts/build_xpi.py
```

The build writes `dist/Zotero-Venue-Year-Prefix.xpi`.

CCF catalogue provenance: [CCF-SOURCES.md](addon/CCF-SOURCES.md).

## License

[MIT](LICENSE)

