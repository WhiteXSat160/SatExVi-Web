# SatExVi-Web

Public frontend and standalone HTML build for the SatExVi satellite catalog.

## Standalone HTML

The GitHub Actions workflow **Build standalone SatExVi HTML** creates `SatExVi.html`.
The generated file embeds the complete sanitized catalog as deterministic gzip-compressed
Base64 data. It does not fetch JSON, require a server, or depend on Cloudflare. Open it
locally in a modern browser (Chrome, Edge, Firefox or Safari). Internet is only needed
for opening external LyngSat reference links.

GitHub Actions publishes the self-contained application through **GitHub Pages** after a successful push to `main` or a manual workflow run. The same file is available at the Pages root and at `/SatExVi.html`. Pull requests run build and validation checks but do not deploy.

Before the first deployment, enable Pages once in **Settings → Pages → Build and deployment → Source → GitHub Actions**. No Cloudflare account, Worker, token, or deployment is part of this workflow.

A permanent downloadable copy is also published as a GitHub Release:
**[Download SatExVi.html](https://github.com/WhiteXSat160/SatExVi-Web/releases/download/standalone-latest/SatExVi.html)**

The normal `index.html` remains the editable development source; the standalone file is generated and must not be edited manually.

## Explorer features

- Search and filter satellites, transponders, TV, Radio, Feeds, Data and other services.
- Dedicated filters for provider, encryption, band, frequency, DVB system, modulation, symbol rate, FEC and polarization.
- Hybrid card/table browsing with persistent light and dark themes.
- A curated field registry and global search that omit excluded identifiers, beam, URLs and audio-language metadata.
- Advanced field filters and saved workspace profiles.
- Transponder comparison.
- Custom output fields, ordering and TXT/CSV/JSON export using the approved catalog fields, with spreadsheet-formula protection in CSV files.
- Cached, debounced search and responsive mobile controls for lower repeated work on phones.

## Data model

The published JSON is an array of satellites. Each satellite contains `name`,
`position_deg` and `transponders`; each transponder contains tuning metadata and
a `channels` array. The private repository's sanitizer controls the public fields.

## Data source and attribution

Data source: [LyngSat](https://www.lyngsat.com/). Verify source terms and redistribution
permissions before reuse. SatExVi is an independent catalog interface and is not
affiliated with LyngSat.
