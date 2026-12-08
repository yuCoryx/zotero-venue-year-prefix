"use strict";
var PrefixEditor = (() => {
  const PREFIX = /^\s*[\[【［]([^\]】］\r\n]*\b(?:19|20)\d{2}\b[^\]】］\r\n]*)[\]】］]\s*/;
  function splitTitle(title) {
    const match = PREFIX.exec(title || "");
    return {base: match ? title.slice(match[0].length) : title || "", prefix: match?.[1] || "",
      replaceable: !match || /^arxiv\s+(?:19|20)\d{2}$/i.test(match[1])};
  }
  function manualTitle(title, input) {
    const match = /^(.+?)\s+((?:19|20)\d{2})$/.exec(String(input || "").trim());
    if (!match || /[\[\]【】\r\n]/.test(match[1]) || match[1].length > 80)
      throw new Error("请按“会议/期刊 年份”填写，例如 ICML 2026 或 EMNLP Findings 2025。");
    const base = splitTitle(title).base;
    if (!base.trim()) throw new Error("条目标题为空，无法设置前缀。");
    const label = match[1].replace(/\s+/g, " ").trim() + " " + match[2];
    return {label, title: "[" + label + "] " + base};
  }
  return {splitTitle, manualTitle};
})();
