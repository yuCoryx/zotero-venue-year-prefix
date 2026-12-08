# 🦉 Zotero Venue Year Prefix

A Zotero 10.0.x add-on that prefixes newly added titles with the publication venue and year.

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

## 🔎 How it works

- Reads conference and proceedings fields, dates, and identifiers already stored in Zotero. Recognizes common venues such as ACL, EMNLP, ICLR, ICML, NeurIPS, IJCAI, and AAAI.
- For an arXiv item without local conference metadata, queries [OpenAlex](https://help.openalex.org/api/) by arXiv ID. If the records are indexed separately, searches by paper title and checks the title and first author before using a published conference record.
- The OpenAlex requests send the public arXiv ID and, if needed, the paper title. Author matching runs locally. If OpenAlex is unavailable or the match is inconclusive, the add-on uses the arXiv prefix.
- Checks regular items added to **My Library** after activation, on import and subsequent edits. A confirmed venue can replace an `[arXiv Year]` prefix. Other existing year prefixes are preserved.
- Saves the prefix in Zotero's **Title** field, so the title shown in citations and exports can include the prefix.

## 🌱 中文说明

适用于 Zotero 10.0.x。「我的文库」中新加入的 arXiv 条目会优先使用已有的会议信息。缺少会议信息时，插件按 arXiv ID 查询 OpenAlex，必要时用标题补查，并在本地核对标题和第一作者。确认正式会议收录后，使用会议和发表年份，例如 LoRA 的 `[ICLR 2022]`。未查到、结果不明确或网络不可用时，使用 `[arXiv 年份]`。前缀写入 Zotero 的「标题」字段。

## Build and test

```sh
node tests/check-plugin.cjs
python3 scripts/build_xpi.py
```

The build writes `dist/Zotero-Venue-Year-Prefix.xpi`.

## License

[MIT](LICENSE)
