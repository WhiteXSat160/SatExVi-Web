#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const html = fs.readFileSync("index.html", "utf8");

function extract(startMarker, endMarker) {
  const start = html.indexOf(startMarker);
  const end = html.indexOf(endMarker, start);
  assert(start >= 0 && end > start, `Could not locate helper block: ${startMarker}`);
  return html.slice(start, end);
}

const csvHelpers = extract("function csvSafe(", "const getKey");
const csvContext = {};
vm.runInNewContext(
  csvHelpers + "\nglobalThis.csvSafe = csvSafe; globalThis.csvQuote = csvQuote;",
  csvContext
);

for (const [input, expected] of [
  ["=1+1", "'=1+1"],
  [" +CMD()", "' +CMD()"],
  ["@SUM(A1:A2)", "'@SUM(A1:A2)"],
  ["-HYPERLINK(\"https://example.invalid\")", "'-HYPERLINK(\"https://example.invalid\")"],
  ["-123.45", "-123.45"],
  ["ordinary text", "ordinary text"],
]) {
  assert.equal(csvContext.csvSafe(input), expected, `CSV safety failed for ${input}`);
}
assert.equal(csvContext.csvQuote('a"b'), '"a""b"', "CSV quote escaping failed");

const searchHelpers = extract("function flattenSearchValues(", "function buildDimensionFilters");
const searchContext = {};
vm.runInNewContext(
  'const searchTextCache = new WeakMap(); let activeQuery = "";\n' +
    'const SEARCH_ALLOWED = new Set(["name","position","tp","system","modulation","frequency","symbol_rate","polarization","band","fec","provider_name","compression","format","encryption","type"]);\n' +
    'const SEARCH_EXCLUDED = new Set(["beam","sid","url","audio","audio_language","audio_languages","pid","vpid","apid","pcr","raw_cells","row_data","cn","cn_audio_raw","country","category","package","source_regions","page_status","page_error","page_note","source_provenance","source_files","contributor","extra","onid_tid"]);\n' +
    searchHelpers +
    '\nglobalThis.testSearch = (s,t,c,q) => { activeQuery = q.toLocaleLowerCase(); return queryMatch(s,t,c); };',
  searchContext
);

const satellite = { name: "Orbit-7", transponders: [{ channels: [{ name: "hidden-satellite-child" }] }] };
const transponder = { frequency: "10700", channels: [{ name: "hidden-transponder-child" }] };
const service = { name: "World News", audio: ["eng"], nested: { provider: "Example Network" } };
assert.equal(searchContext.testSearch(satellite, transponder, service, "world news"), true);
assert.equal(searchContext.testSearch(satellite, transponder, service, "10700"), true);
assert.equal(searchContext.testSearch(satellite, transponder, service, "orbit-7"), true);
assert.equal(searchContext.testSearch(satellite, transponder, service, "hidden-transponder-child"), false);
assert.equal(searchContext.testSearch(satellite, transponder, service, "not-present"), false);
assert.equal(searchContext.testSearch(satellite, transponder, service, "eng"), false, "Audio-language metadata must not be globally searchable");
assert.ok(html.includes("const ALLOWED_FIELDS="), "Custom field registry must use the approved field inventory");
assert.ok(html.includes("SEARCH_EXCLUDED"), "Search must exclude private identifiers and source metadata");
assert.ok(!html.includes("id=\"language\"") && !html.includes("audioLanguages(c)"), "Audio-language UI and extraction must be absent");
assert.ok(!html.includes("<th>SID</th>") && !html.includes("c.sid||"), "SID must not be displayed");
assert.ok(html.includes("id=\"themeToggle\"") && html.includes("function applyTheme(theme)"), "Light/dark theme toggle must exist");
assert.ok(html.includes("function tableView(rows)") && html.includes("id=\"tableView\""), "Hybrid table/card view must exist");
assert.ok(!html.includes("target=\"_blank\"") && !html.includes("linkFor(c.url)"), "Source and channel links must not be exposed in the UI");
assert.ok(!html.includes("LyngSat ↗") && !html.includes("Data source:"), "External source branding must not appear in the product UI");

assert.ok(html.includes("renderAnalytics(catalog)"), "Analytics must reuse the already-loaded catalog");
assert.ok(!html.includes("async function loadAnalytics()"), "Analytics must not fetch and decompress the catalog a second time");
assert.ok(html.includes("const pos=posLabel(s);"), "Orbital chart labels must use the canonical position formatter");
assert.ok(html.includes("esc(label)"), "Chart labels must be HTML-escaped");
assert.ok(html.includes("const fieldsByLevel={satellite:[],transponder:[],service:[]}"), "Registry fields must be grouped by object level");
assert.ok(html.includes("collect(t,fieldsByLevel.transponder)") && html.includes("collect(c,fieldsByLevel.service)"), "Registry values must be collected only from matching object-level fields");
assert.ok(html.includes("visibleTPsCache=new WeakMap()"), "Filtered transponders must have a per-render cache");
assert.ok(html.includes("const cached=visibleTPsCache.get(s)"), "Repeated satellite filter passes must reuse visible transponders");
assert.ok(html.includes("visibleTPsCache=new WeakMap();filtered=visibleSatellites()"), "Transponder cache must be reset for every render");
assert.ok(html.includes("serviceCountCache=new WeakMap()") && html.includes("serviceCountCache.set(s,cached)"), "Total service counts must be cached for sorting and cards");

const serviceHelpers = extract("function services(s)", "const typeClass");
const serviceContext = { serviceCountCache: new WeakMap() };
vm.runInNewContext(serviceHelpers + "\nglobalThis.countServices = services;", serviceContext);
const serviceRecord = { transponders: [{ channels: [{}, {}] }, { channels: [{}] }] };
assert.equal(serviceContext.countServices(serviceRecord), 3, "Service totals must be correct");
serviceRecord.transponders.push({ channels: [{}, {}, {}] });
assert.equal(serviceContext.countServices(serviceRecord), 3, "Cached totals must avoid repeated full-catalog counting");

const passLevelSource = extract("function passLevel(", "function flattenSearchValues");
const passLevelContext = {
  advanced: [
    { level: "satellite", key: "name", expected: "Orbit-7" },
    { level: "service", key: "type", expected: "TV" },
  ],
  valueOf: (f, s, t, c) => ({ satellite: s, transponder: t, service: c }[f.level]?.[f.key]),
  compareFilter: (f, value) => value === f.expected,
};
vm.runInNewContext(passLevelSource + ";globalThis.passLevel = passLevel;", passLevelContext);
assert.equal(passLevelContext.passLevel("satellite", { name: "Orbit-7" }, null, null), true, "Satellite-level filters must ignore other levels");
assert.equal(passLevelContext.passLevel("service", null, null, { type: "TV" }), true, "Service-level filters must match service fields");
assert.equal(passLevelContext.passLevel("service", null, null, { type: "Radio" }), false, "Service-level filters must reject non-matching records");
assert.ok(!passLevelSource.includes("advanced.filter"), "Advanced filtering must avoid allocating a filtered array for every record");

const filterSource = extract("function visibleTPs(s)", "function visibleSatellites()");
let channelPasses = 0;
const filterContext = {
  visibleTPsCache: new WeakMap(),
  advanced: [],
  activeQuery: "",
  passLevel: () => true,
  num: Number,
  visibleChannels: (s, t) => { channelPasses++; return t.channels; },
  queryMatch: () => false,
  $: () => ({ value: "", checked: false }),
};
vm.runInNewContext(filterSource + "\nglobalThis.filterTPs = visibleTPs;", filterContext);
const filterRecord = { transponders: [{ frequency: "11000", channels: [{}] }, { frequency: "12000", channels: [{}] }] };
const firstFiltered = filterContext.filterTPs(filterRecord);
const secondFiltered = filterContext.filterTPs(filterRecord);
assert.equal(firstFiltered.length, 2, "Transponder filtering must preserve matching records");
assert.equal(secondFiltered, firstFiltered, "Repeated filtering in one render must reuse the cached array");
assert.equal(channelPasses, 2, "Service filters must run only once per transponder in a render");

const rowSource = extract("function selectedRows()", "function exportCustom()");
const satelliteA = { name: "Sat-A", transponders: [
  { frequency: "11000", channels: [{ name: "A1" }, { name: "A2" }] },
  { frequency: "12000", channels: [] },
] };
const satelliteB = { name: "Sat-B", transponders: [{ frequency: "13000", channels: [{ name: "B1" }] }] };
const rowContext = {
  filtered: [satelliteA, satelliteB],
  visibleTPs: s => s.transponders,
  visibleChannels: (s, t) => t.channels,
  $: id => ({ value: id === "outputLevel" ? rowContext.level : "" }),
  level: "service",
};
vm.runInNewContext(rowSource + "\nglobalThis.getRows = selectedRows;", rowContext);
const serviceRows = rowContext.getRows();
assert.equal(serviceRows.length, 3, "Service export must create exactly one row per actual service");
assert.ok(serviceRows.every(row => row.c && row.c.name), "Service export must not create phantom rows for empty transponders");
rowContext.level = "transponder";
assert.equal(rowContext.getRows().length, 3, "Transponder export must include every matching transponder");
rowContext.level = "satellite";
assert.equal(rowContext.getRows().length, 2, "Satellite export must include one row per matching satellite");


assert.ok(html.includes(".satname>div:last-child{min-width:0}") && html.includes("overflow-wrap:anywhere"), "Mobile satellite names must wrap without forcing horizontal overflow");

const localization = extract("function localizeTree(", "function chartBar(");
assert.ok(localization.includes("document.createTreeWalker"), "Localization must traverse text nodes");
assert.ok(localization.includes("NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT"), "Localization must traverse elements and text nodes in one pass");
assert.ok(!localization.includes("querySelectorAll"), "Localization must avoid a second full subtree traversal");
assert.ok(localization.includes("translateNode(walker.currentNode)"), "Every discovered text node must be translated");

assert.ok(html.includes('id="changesPanel"'), "Service change summary panel must be present");
assert.ok(html.includes("function renderServiceChanges(report)"), "Service change renderer must be present");
assert.ok(html.includes('fetch("./data/service_changes.json"'), "Frontend must load the service change report");
assert.ok(html.includes("s.details_truncated"), "Frontend must disclose when change details are bounded");
assert.ok(html.includes("service_name_before") && html.includes("changed_fields"), "Modified service records must show old names and changed fields");
assert.ok(html.includes("tp.row_updated_at"), "TP update dates must be displayed in satellite cards");
assert.ok(html.includes('"Updated":t.row_updated_at||"—"'), "TP update dates must be available in transponder comparison exports");
assert.ok(html.includes('"Updated":"تاریخ به‌روزرسانی"'), "TP update date label must be localized");

const registrySource = extract("const ALLOWED_FIELDS=", "function buildRegistry()");
const registryContext = {};
vm.runInNewContext(
  registrySource +
    "\nglobalThis.contract = { fields: ALLOWED_FIELDS, searchable: [...SEARCH_ALLOWED], excluded: [...SEARCH_EXCLUDED], allowedField };",
  registryContext
);
const fieldContract = JSON.parse(JSON.stringify(registryContext.contract.fields));
assert.deepEqual(fieldContract, {
  satellite: ["name", "position"],
  transponder: ["tp", "system", "modulation", "frequency", "symbol_rate", "polarization", "band", "fec", "provider_name"],
  service: ["name", "provider_name", "compression", "format", "encryption"],
}, "The export/filter field registry must match the user's approved field inventory exactly");
const excludedFields = [
  "beam", "sid", "url", "audio", "audio_language", "audio_languages",
  "pid", "vpid", "apid", "pcr", "raw_cells", "row_data", "cn",
  "cn_audio_raw", "country", "category", "package",
];
for (const level of ["satellite", "transponder", "service"]) {
  for (const key of excludedFields) {
    assert.equal(registryContext.contract.allowedField(level, key), false,
      `Excluded field ${level}.${key} must never enter the registry`);
  }
}
for (const [level, keys] of Object.entries(fieldContract)) {
  for (const key of keys) {
    assert.equal(registryContext.contract.allowedField(level, key), true,
      `Approved field ${level}.${key} must remain available`);
  }
}
assert.ok(registryContext.contract.searchable.includes("type"),
  "Service type must remain searchable/filterable even though it is a dimension, not an export field");
assert.ok(!excludedFields.some(key => registryContext.contract.searchable.includes(key)),
  "Excluded identifiers and metadata must never be globally searchable");

const filterControlsLine = html.match(/const FILTER_CONTROLS=\[([^\]]+)\];/);
assert.ok(filterControlsLine, "Workspace profile filter controls must be declared");
const profileControlIds = [...filterControlsLine[1].matchAll(/"([^"]+)"/g)].map(match => match[1]);
assert.ok(!profileControlIds.includes("language"), "Audio-language control must not be referenced by workspace profiles");
for (const id of profileControlIds) {
  assert.ok(html.includes(`id="${id}"`), `Workspace profile control ${id} must exist in the UI`);
}

console.log("FRONTEND_HELPERS_OK csv_safety=6 search_cases=5 analytics_checks=4 field_contract=exact exclusions=17 profile_controls=valid");
