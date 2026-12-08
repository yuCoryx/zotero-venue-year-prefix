# 🦉 Zotero Venue Year Prefix

[![English](https://img.shields.io/badge/English-596477?style=for-the-badge)](README.md)
[![简体中文](https://img.shields.io/badge/%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-5945A8?style=for-the-badge)](README.zh-CN.md)

适用于 Zotero 10.0.x 的插件，可为新加入的论文标题加上会议和发表年份。

## ✨ 示例

![通过 DOI 导入论文后，Zotero 中的标题带有 EMNLP 2025 前缀。](docs/doi-import-example.png)

上图展示了通过 DOI 导入一篇 [EMNLP 2025 会议论文](https://aclanthology.org/2025.emnlp-industry.170/)后的效果。

- ACL 论文的标题会加上 `[ACL 2025]`。
- EMNLP Findings 论文会使用 `[EMNLP 2026 Findings]`。
- 从 arXiv 导入 [LoRA](https://arxiv.org/abs/2106.09685) 时，查到正式会议记录后会使用 `[ICLR 2022]`。
- 未确认会议收录的 arXiv 预印本会使用 `[arXiv 2026]`。

## 📦 安装

1. 从[最新版本](https://github.com/yuCoryx/zotero-venue-year-prefix/releases/latest)下载 `Zotero-Venue-Year-Prefix.xpi`。
2. 在 Zotero 打开 **工具 → 插件 → 齿轮菜单 → 从文件安装插件…**。
3. 选择下载的 XPI 文件。之后加入「我的文库」的条目会自动处理。

## 🔎 工作方式

- 读取 Zotero 条目中已有的会议、论文集、日期和标识符，识别 ACL、EMNLP、ICLR、ICML、NeurIPS、IJCAI、AAAI 等常见会议。
- arXiv 条目缺少会议信息时，插件按 arXiv ID 查询 [OpenAlex](https://help.openalex.org/api/)。遇到分开收录的记录时，插件用标题补查，并在本地核对标题和第一作者。
- 查询会发送公开的 arXiv ID，必要时也会发送论文标题。结果不明确或网络不可用时，使用 `[arXiv 年份]`。
- 插件检查激活后加入「我的文库」的常规条目，在导入或后续编辑时触发。确认正式发表后可以替换已有的 `[arXiv 年份]` 前缀。
- 前缀写入 Zotero 的「标题」字段，因此引用或导出也可能包含前缀。

## 构建与测试

```sh
node tests/check-plugin.cjs
python3 scripts/build_xpi.py
```

构建产物位于 `dist/Zotero-Venue-Year-Prefix.xpi`。

## 许可证

[MIT](LICENSE)
