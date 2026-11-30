# Zotero Venue Year Prefix

A Zotero 10.0.x add-on that prefixes newly added titles with the publication venue and year.

## Example

![A Zotero DOI import showing the publisher's title and the same title saved with an EMNLP 2025 prefix.](docs/doi-import-example.png)

This example shows the result of importing a [paper from the EMNLP 2025 proceedings](https://aclanthology.org/2025.emnlp-industry.170/) by DOI.

- `Paper title` becomes `[ACL 2025] Paper title`
- An EMNLP Findings paper uses `[EMNLP 2026 Findings]`
- An identifiable arXiv preprint uses `[arXiv 2026]`

## Install

1. Download `Zotero-Venue-Year-Prefix.xpi` from the [latest release](https://github.com/yuCoryx/zotero-venue-year-prefix/releases/latest).
2. In Zotero, open **Tools → Plugins → gear menu → Install Plugin From File…**.
3. Select the XPI. New entries in **My Library** are processed automatically.

## How it works

- Reads conference and proceedings fields, dates, and identifiers already stored in Zotero. Recognizes common venues such as ACL, EMNLP, ICLR, ICML, NeurIPS, IJCAI, and AAAI.
- Checks new items when they arrive and when their metadata is subsequently filled in. Items with incomplete venue information or an existing year prefix are skipped.
- Applies to regular entries added to **My Library** after activation. Conference lookup runs locally. Zotero uses GitHub to check for add-on updates.
- Saves the prefix in Zotero's **Title** field, so the title shown in citations and exports can include the prefix.

## 中文说明

适用于 Zotero 10.0.x。安装后，为「我的文库」中新加入且能识别发表信息的条目自动添加 `[会议 年份]`。已识别的 arXiv 预印本使用 `[arXiv 年份]`，已有年份前缀或信息不足的条目会跳过。前缀写入 Zotero 的「标题」字段。

## Build and test

```sh
node tests/check-plugin.cjs
python3 scripts/build_xpi.py
```

The build writes `dist/Zotero-Venue-Year-Prefix.xpi`.

## License

[MIT](LICENSE)
