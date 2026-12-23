#!/usr/bin/env python3
"""Build a self-contained SatExVi HTML file with gzip-compressed inline catalog data."""
from __future__ import annotations

import base64
import gzip
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def compact_json(path: Path) -> bytes | None:
    if not path.exists():
        return None
    value = json.loads(path.read_text(encoding="utf-8"))
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


def payload_tag(element_id: str, data: bytes) -> str:
    encoded = base64.b64encode(gzip.compress(data, compresslevel=9, mtime=0)).decode("ascii")
    return f'<script id="{element_id}" type="application/gzip-base64">{encoded}</script>'


def main() -> None:
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    catalog = compact_json(ROOT / "data" / "satellites.json")
    if catalog is None:
        raise SystemExit("Required dataset data/satellites.json is missing.")
    quality = compact_json(ROOT / "data" / "quality.json")
    service_changes = compact_json(ROOT / "data" / "service_changes.json")

    loader = """
async function loadEmbeddedJSON(id){
 const node=$(id);if(!node)throw new Error("Embedded data missing: "+id);
 if(typeof DecompressionStream==="undefined")throw new Error("This browser does not support gzip decompression. Please use an up-to-date Chrome, Edge, Firefox or Safari.");
 const binary=Uint8Array.from(atob(node.textContent.trim()),c=>c.charCodeAt(0));
 const stream=new Blob([binary]).stream().pipeThrough(new DecompressionStream("gzip"));
 return await new Response(stream).json();
}
"""
    marker = 'const $=id=>document.getElementById(id),PAGE_SIZE=12;'
    if html.count(marker) != 1:
        raise SystemExit("Could not locate the expected application bootstrap marker.")
    html = html.replace(marker, marker + loader, 1)

    old_catalog = re.compile(
        r'const r=await fetch\("./data/satellites\\.json",\{cache:"no-store"\}\);\\s*'
        r'if\(!r\\.ok\)throw new Error\("HTTP "\+r\\.status\);\\s*'
        r'const d=await r\\.json\(\);'
    )
    html, catalog_replacements = old_catalog.subn(
        'const d=await loadEmbeddedJSON("satexvi-catalog");', html, count=1
    )
    if catalog_replacements != 1:
        raise SystemExit("Could not locate the catalog fetch code.")

    old_quality = 'const qr=await fetch("./data/quality.json",{cache:"no-store"});if(qr.ok){const qd=await qr.json();if(qd&&qd.schema_version===1&&qd.summary&&qd.counts)qualityReport=qd;}'
    old_changes = 'const cr=await fetch("./data/service_changes.json",{cache:"no-store"});if(cr.ok){const cd=await cr.json();renderServiceChanges(cd);}'
    if html.count(old_quality) != 1:
        raise SystemExit("Could not locate the optional quality-report fetch code.")
    if quality is not None:
        html = html.replace(old_quality, 'const qd=await loadEmbeddedJSON("satexvi-quality");if(qd&&qd.schema_version===1&&qd.summary&&qd.counts)qualityReport=qd;', 1)
    else:
        html = html.replace(old_quality, '/* No saved quality report was included in this build. */', 1)

    if html.count(old_changes) != 1:
        raise SystemExit("Could not locate the optional service-change report fetch code.")
    if service_changes is not None:
        html = html.replace(old_changes, 'const cd=await loadEmbeddedJSON("satexvi-service-changes");renderServiceChanges(cd);', 1)
    else:
        html = html.replace(old_changes, 'renderServiceChanges(null);', 1)

    data_tags = payload_tag("satexvi-catalog", catalog)
    if quality is not None:
        data_tags += chr(10) + payload_tag("satexvi-quality", quality)
    if service_changes is not None:
        data_tags += chr(10) + payload_tag("satexvi-service-changes", service_changes)
    insertion = "<script>" + chr(10) + "(function(){"
    if html.count(insertion) != 1:
        raise SystemExit("Could not locate the application script tag.")
    html = html.replace(insertion, data_tags + chr(10) + insertion, 1)

    html = html.replace('<span id="loadedAt">Public dataset · <a href="./data/satellites.json">JSON data ↗</a></span>',
                        '<span id="loadedAt">Standalone offline catalog</span>')
    output = ROOT / "SatExVi.html"
    output.write_text(html, encoding="utf-8")
    print(f"Built {output.name}: {output.stat().st_size:,} bytes")
    print(f"Embedded catalog: {len(catalog):,} bytes JSON")
    print(f"Embedded quality report: {'yes' if quality is not None else 'no'}")
    print(f"Embedded service-change report: {'yes' if service_changes is not None else 'no'}")


if __name__ == "__main__":
    main()
