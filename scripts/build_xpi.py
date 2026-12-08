"""Build the Zotero extension from the checked-in add-on files."""

from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


ROOT = Path(__file__).resolve().parents[1]
ADDON_FILES = ("manifest.json", "bootstrap.js", "venue.js", "prefix-editor.js", "title-search.js", "ccf-catalog.js", "CCF-SOURCES.md", "venue.svg", "locale/en-US/venue-year-prefix.ftl", "locale/zh-CN/venue-year-prefix.ftl")


def main() -> None:
    output = ROOT / "dist" / "Zotero-Venue-Year-Prefix.xpi"
    output.parent.mkdir(exist_ok=True)
    with ZipFile(output, "w") as archive:
        for name in ADDON_FILES:
            entry = ZipInfo(name)
            entry.compress_type = ZIP_DEFLATED
            entry.external_attr = 0o644 << 16
            archive.writestr(entry, (ROOT / "addon" / name).read_bytes())
        entry = ZipInfo("LICENSE")
        entry.compress_type = ZIP_DEFLATED
        entry.external_attr = 0o644 << 16
        archive.writestr(entry, (ROOT / "LICENSE").read_bytes())
    print(output)


if __name__ == "__main__":
    main()
