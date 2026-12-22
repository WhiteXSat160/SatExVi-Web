# SatExVi-Web

Public frontend and standalone HTML build for the SatExVi satellite catalog.

## Standalone HTML

The GitHub Actions workflow **Build standalone SatExVi HTML** creates `SatExVi.html`.
The generated file embeds the complete sanitized catalog as deterministic gzip-compressed
Base64 data. It does not fetch JSON, require a server, or depend on Cloudflare. Open it
locally in a modern browser (Chrome, Edge, Firefox or Safari). Internet is only needed
for opening external LyngSat reference links.

## GitHub Pages hosting

The **Build and deploy SatExVi to GitHub Pages** workflow builds and validates the standalone file, then publishes it through GitHub Pages. The published site serves the same self-contained application at the Pages root and at `/SatExVi.html`. Pull requests run validation/build checks without deploying. Pushes to `main` and manual workflow runs deploy the site.

Before the first deployment, enable GitHub Pages for this repository: **Settings → Pages → Build and deployment → Source → GitHub Actions**. No Cloudflare account, worker, token, or deployment is used by this workflow.

For a local/offline copy, run **Actions → Build and deploy SatExVi to GitHub Pages → Run workflow** and download the `SatExVi-Standalone-HTML` artifact from the completed run.

The normal `index.html` remains the editable development source and reads
`data/satellites.json` during development. The standalone file is generated from
that source and the current public dataset; do not edit the generated file manually.

## Explorer features

- Search and filter satellites, transponders, TV, Radio, Feeds, Data and other services.
- Dedicated filters for audio language, provider, encryption, band, frequency, DVB system, modulation, symbol rate, FEC and polarization.
- Advanced field filters and saved workspace profiles.
- Transponder comparison.
- Custom output fields, ordering and TXT/CSV/JSON export, with spreadsheet-formula protection in CSV files.
- Cached, debounced search and responsive mobile controls for lower repeated work on phones.

## Data model

The published JSON is an array of satellites. Each satellite contains `name`,
`position_deg` and `transponders`; each transponder contains tuning metadata and
a `channels` array. The private repository's sanitizer controls the public fields.

## Data source and attribution

Data source: [LyngSat](https://www.lyngsat.com/). Verify source terms and redistribution
permissions before reuse. SatExVi is an independent catalog interface and is not
affiliated with LyngSat.
