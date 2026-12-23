#!/usr/bin/env python3
"""Validate the public SatExVi dataset and inline browser JavaScript."""
import json
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
html = (root / "index.html").read_text(encoding="utf-8")
data = json.loads((root / "data/satellites.json").read_text(encoding="utf-8"))
if not isinstance(data, list) or not data:
    raise SystemExit("FAIL: catalog must be a non-empty array")
quality_path = root / "data/quality.json"
if quality_path.exists():
    quality = json.loads(quality_path.read_text(encoding="utf-8"))
    if not isinstance(quality, dict) or quality.get("schema_version") != 1:
        raise SystemExit("FAIL: invalid public quality report schema")
    if quality.get("status") not in {"ok", "warning", "error", "unknown"}:
        raise SystemExit("FAIL: invalid public quality status")
    summary = quality.get("summary")
    counts = quality.get("counts")
    if not isinstance(summary, dict) or not isinstance(counts, dict):
        raise SystemExit("FAIL: invalid public quality report structure")
    allowed_summary = {"satellites", "transponders", "services", "empty_transponders", "unknown_services", "service_count_mismatches", "missing_or_unparsed_satellites", "known_no_detail_satellites", "duplicate_transponder_identities", "duplicate_service_identities"}
    if not set(summary).issubset(allowed_summary):
        raise SystemExit("FAIL: unapproved public quality summary field")
    for key, value in summary.items():
        if not isinstance(value, int) or isinstance(value, bool) or value < 0:
            raise SystemExit("FAIL: invalid public quality summary count: " + key)
    for group in ("page_status", "service_types", "access_statuses", "bands", "systems"):
        values = counts.get(group)
        if not isinstance(values, dict) or any(not isinstance(k, str) or not isinstance(v, int) or v < 0 for k, v in values.items()):
            raise SystemExit("FAIL: invalid public quality count group: " + group)
service_changes_path = root / "data/service_changes.json"
if service_changes_path.exists():
    service_changes = json.loads(service_changes_path.read_text(encoding="utf-8"))
    if not isinstance(service_changes, dict) or service_changes.get("schema_version") != 1:
        raise SystemExit("FAIL: invalid public service-change report schema")
    if service_changes.get("status") not in {"ok", "unavailable"}:
        raise SystemExit("FAIL: invalid public service-change report status")
    summary = service_changes.get("summary")
    items = service_changes.get("changes")
    if not isinstance(summary, dict) or not isinstance(items, list):
        raise SystemExit("FAIL: invalid public service-change report structure")
    for key in ("before_services", "after_services", "added", "removed", "modified", "unchanged", "details_included", "details_limit"):
        if not isinstance(summary.get(key), int) or summary[key] < 0:
            raise SystemExit("FAIL: invalid service-change summary count: " + key)
    if any(not isinstance(item, dict) or item.get("change") not in {"added", "removed", "modified"} for item in items):
        raise SystemExit("FAIL: invalid service-change record")
if not re.search(r'fetch\(["\']\./data/satellites\.json["\']', html):
    raise SystemExit("FAIL: frontend dataset URL missing")
scripts = re.findall(r"<script>([\s\S]*?)</script>", html, re.I)
if len(scripts) != 1:
    raise SystemExit(f"FAIL: expected one inline application script, found {len(scripts)}")
for marker in ("Advanced field filters", "Custom output", "buildRegistry", "flattenSearchValues", "searchableObjectText", "searchTextCache", "visibleChannelCache", "csvSafe", "csvQuote", "setTimeout(()=>{page=1;render();},160)", "All providers", "All encryption", "All symbol rates", "All FEC values", "buildDimensionFilters", "providerMatches", "exportCustom", "fieldKey", "access_status", "Search & workspace profiles", "captureWorkspace", "applyWorkspace", "saveWorkspaceProfile", "importWorkspaceProfiles", "downloadWorkspaceProfiles", "satexvi-workspace-profiles-v1", "Transponder comparison", "buildTPIndex", "tpKeyByObject", "compareSelected.length>=4", "renderCompare", "exportCompare", "COMPARE_FIELDS", "data-compare-key", "data-compare-remove", "Catalog integrity", "updateQualityPanel", "qualityCounts", "qualityExceptions", "Unknown records are retained as unknown", "Latest saved audit", "renderSavedQualityReport", "data/quality.json", "ALLOWED_FIELDS", "SEARCH_EXCLUDED", "themeToggle", "function tableView(rows)"):
    if marker not in html:
        raise SystemExit(f"FAIL: field explorer feature missing: {marker}")
(root / ".inline-app-check.js").write_text(scripts[0], encoding="utf-8")
seen_positions = set()
tp_count = service_count = 0
service_type_counts = {}
satellite_fields = {"name", "position", "position_deg", "page_status", "transponders"}
tp_fields = {"tp", "frequency", "polarization", "band", "system", "modulation", "symbol_rate", "fec", "provider_name", "row_updated_at", "channels"}
service_fields = {"name", "provider_name", "type", "compression", "format", "encryption", "access_status"}
forbidden_fields = {"beam", "sid", "url", "audio", "audio_language", "audio_languages", "pid", "vpid", "apid", "pcr", "raw_cells", "row_data", "cn", "cn_audio_raw", "country", "category", "package", "source_regions", "source_provenance", "source_files", "page_error", "page_note", "contributor", "extra", "onid_tid", "video_raw", "system_raw", "row_updated_raw", "tp_label", "tp_label_type"}
def check_keys(record, allowed, label):
    if not isinstance(record, dict) or not set(record).issubset(allowed):
        raise SystemExit("FAIL: unapproved fields in " + label)
    if not set(record).issubset(allowed):
        raise SystemExit("FAIL: invalid record structure in " + label)
for sat in data:
    check_keys(sat, satellite_fields, "satellite")
    if not sat.get("name"):
        raise SystemExit("FAIL: invalid satellite record")
    if not isinstance(sat.get("position_deg"), (int, float)):
        raise SystemExit(f"FAIL: missing numeric position_deg for {sat.get('name')}")
    if not -30 <= sat["position_deg"] <= 130:
        raise SystemExit(f"FAIL: satellite outside requested orbital span: {sat['name']} ({sat['position_deg']})")
    seen_positions.add(sat["position_deg"])
    if not isinstance(sat.get("transponders"), list):
        raise SystemExit(f"FAIL: invalid transponders for {sat['name']}")
    for tp in sat["transponders"]:
        check_keys(tp, tp_fields, "transponder")
        tp_count += 1
        if not isinstance(tp.get("channels"), list):
            raise SystemExit("FAIL: invalid channels array")
        service_count += len(tp["channels"])
        for ch in tp["channels"]:
            check_keys(ch, service_fields, "service")
            service_type = ch.get("type") or "unknown"
            service_type_counts[service_type] = service_type_counts.get(service_type, 0) + 1
            if service_type not in {"TV", "Radio", "Feed", "Data", "unknown"}:
                raise SystemExit(f"FAIL: unexpected service type: {service_type}")
            if not ch.get("name"):
                raise SystemExit("FAIL: service without name")
def assert_no_forbidden(value, path="$"):
    if isinstance(value, dict):
        for key, child in value.items():
            if str(key).lower() in forbidden_fields:
                raise SystemExit(f"FAIL: forbidden public field {path}.{key}")
            assert_no_forbidden(child, path + "." + str(key))
    elif isinstance(value, list):
        for index, child in enumerate(value):
            assert_no_forbidden(child, f"{path}[{index}]")
assert_no_forbidden(data)
if quality_path.exists():
    assert_no_forbidden(quality)
if service_changes_path.exists():
    assert_no_forbidden(service_changes)
(root / ".inline-app-check.js").unlink()

# Windows desktop PWA installation compatibility contract.
for marker in ("function isWindowsDevice()", 'navigator.userAgentData.platform==="Windows"', 'function getDesktopBrowser()', 'return "edge"', 'return "chrome"', 'return "firefox"', "Install this site as an app", "Save and share", "Install page as app", "راهنمای نصب ویندوز", "منوی Start"):
    if marker not in html:
        raise SystemExit("FAIL: Windows install guidance missing: " + marker)
if not re.search(r'function configureInstallGuide\(\)[\s\S]{0,9000}else if\(windows\)', html):
    raise SystemExit("FAIL: Windows install guide is not selected by platform detection")
print("WINDOWS_PWA_CONTRACT_VALID: Edge/Chrome install paths, Firefox fallback and Windows detection")

# iOS/iPadOS Safari PWA and offline-install compatibility contract.
manifest = json.loads((root / "manifest.webmanifest").read_text(encoding="utf-8"))
sw = (root / "sw.js").read_text(encoding="utf-8")
if '<link rel="apple-touch-icon"' not in html:
    raise SystemExit("FAIL: Apple touch icon link missing")
if '<meta name="apple-mobile-web-app-capable" content="yes">' not in html:
    raise SystemExit("FAIL: iOS web-app capable metadata missing")
if 'name="apple-mobile-web-app-status-bar-style"' not in html:
    raise SystemExit("FAIL: iOS status-bar metadata missing")
if not (root / "assets/satexvi-icon.svg").is_file():
    raise SystemExit("FAIL: Apple touch icon asset missing")
if manifest.get("display") not in {"standalone", "fullscreen", "minimal-ui"}:
    raise SystemExit("FAIL: PWA manifest display mode missing")
if not re.search(r'function isIOSDevice\(\)[\s\S]{0,400}navigator\.platform==="MacIntel"[\s\S]{0,120}navigator\.maxTouchPoints>1', html):
    raise SystemExit("FAIL: iPadOS desktop-mode detection missing")
for marker in ("Add to Home Screen", "در Safari", "isIOSDevice()", "navigator.serviceWorker.register('./sw.js')"):
    if marker not in html:
        raise SystemExit("FAIL: iOS install/offline flow missing: " + marker)
if 'data/satellites.json' not in sw or 'await data.put("./data/satellites.json",catalogResponse)' not in sw:
    raise SystemExit("FAIL: offline catalog is not mandatory in service-worker install")
print("IOS_PWA_CONTRACT_VALID: Safari install guidance, iPadOS detection, Apple metadata and offline catalog")

print(f"PUBLIC_SITE_VALID satellites={len(data)} positions={len(seen_positions)} transponders={tp_count} services={service_count} service_types={service_type_counts}")
