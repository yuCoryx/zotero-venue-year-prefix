# CCF autocomplete catalogue provenance

The offline catalogue contains 681 factual conference and journal records from the seventh edition of 中国计算机学会推荐国际学术会议和期刊目录 (2026). These names remain attributable to CCF; the plugin license does not relicense the source directory.

- Official announcement: https://www.ccf.org.cn/Academic_Evaluation/By_category/
- Published 2026-03-31, erratum 2026-04-09.
- Official PDF mirror: https://github.com/LovenSar/CCF_RANK/blob/55ca5eae67c26d518c6a8b71ee5827a053086f20/第七版中国计算机学会推荐国际学术会议和期刊目录（正式版）-CCF-ABC.pdf
- PDF SHA256: 271b630b576bf8a4f802e767f5694caded93680e22b3a19bef7902591c45c1d3
- Structured transcription: https://github.com/haozhou-wong/ccf-recommended-list-2026-markdown/blob/dcf1a02335fb44dcaf785997d5c535ab41628a16/data/ccf-2026.json

Verification on 2026-12-03: locally extracted all 681 PDF table rows using pdfplumber. Every abbreviation and full name matched the transcription in source order after punctuation/whitespace normalization. JCOMPLEXI TY (a PDF line wrap) is joined to JCOMPLEXITY in suggestions. The A/B/C labels reflect this directory edition, not a historical ranking or verification of a paper's publication.

Suggestions are read-only and offline. Custom user input never appends to the catalogue or an input-history file. Choosing a suggestion changes the form only; Apply saves the manual paper prefix.
