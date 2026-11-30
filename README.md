# Gemihub Hybrid

**Local answers, connected communities.** An independent Web / Chrome entry
for #BuildHybridAI 2026, extending gemihub with Firebase AI Logic hybrid inference.

[Live Web demo](https://hybrid.gemihub.net/)

![Gemihub Hybrid: grounded shop answers on your device, cloud coordination when you need more](docs/submission/thumbnail.png)

**Implementation status:** deployed and verified in real browsers. Finder and
shop questions answered on-device in desktop Chrome; comparisons and the complete
demo reservation flow used the cloud. A browser without Nano answered the same
shop question through cloud fallback. Firebase Web SDK `13.4.0` is pinned.
See the [implementation brief](specs/BUILD_HYBRID_AI.md) for the approved scope
and acceptance criteria, and [Firebase Agent Skills](docs/firebase-agent-skills.md)
for the official implementation guidance.

In-scope finder and shop text inference uses Firebase AI Logic; deterministic booking and MCP execution
remain authoritative. Existing voice is outside the hybrid conversion; live voice stays off here because it
needs a Gemini API key. Instead, the microphone button beside Send dictates into the chat input with the
browser's speech recognition. When Gemini Nano is ready, the transcript is tidied on the device only
(punctuation, filler words, obvious recognition errors) and never sent to the cloud for this. Ending with
"over" (or 以上 / オーバー in Japanese) sends the message; pressing the microphone stops without sending.
Text the visitor edits while dictating is kept, and only later speech is appended.
Cloud text uses `gemini-3.5-flash-lite`, explicitly configured and changeable
through Remote Config. Local eligible tasks use Gemini Nano in supported Chrome.

[English](README.md) · [日本語](README_ja.md)

**gemihub** is a non-homogenizing local town portal where independent shops can build and run their own bespoke websites simply by talking to AI, and a town-guide AI coordinates across every shop's AI and local community documents to recommend places and itineraries via text, voice, and multiple languages.

> **What we added to gemihub:** Gemihub Hybrid builds on gemihub's conversational
> storefront builder. During #BuildHybridAI 2026, the town guide and shop
> assistants gained Firebase AI Logic hybrid inference, source badges, and diagnostics.
> The public site runs in its own container with fictional shops.
> Inherited `infra/dev/` and `apps/shop/infra/` deployment
> examples target upstream resources and must not be run for this clone.

### Run the hybrid demo

```sh
npm ci
npm run build:finder
npm run build:shop
npm run dev:hybrid
```

Open `http://localhost:8088/`. The town guide and storefronts open in English.
The three restaurants are fictional sample shops;
demo reservations are held in memory and reset when the demo container restarts.
No real mail, payment account or upstream reservation data is used.

Use **Set up on-device AI** above the chat for Chrome setup instructions, then
select **Prepare on-device AI**. Initial model download can take time. If Gemini
Nano is already downloaded in Chrome, the page probes `LanguageModel.availability()`
at startup and loads the model automatically. Cloud chat is available immediately, with up to 40 cloud model calls per rolling 10 minutes per tab. Nano calls that run on-device are unlimited. Each assistant reply displays
an inline telemetry pill reporting the SDK's actual `inferenceSource`, latency,
and policy reason, and three quick-test chips above the input let judges test
on-device FAQ, on-device booking preflight, and cloud multi-shop comparison in one click.

<table>
  <tr>
    <td width="50%"><img src="docs/submission/evidence/finder-on-device.jpg" alt="Town guide answering Robata Akari's hours and menu with Gemini Nano, with an On-device telemetry pill"></td>
    <td width="50%"><img src="docs/submission/evidence/shop-on-device.jpg" alt="Shop assistant asking for the missing booking details on-device, with a booking_preflight telemetry pill"></td>
  </tr>
  <tr>
    <td>Town guide: a published-facts question answered by Gemini Nano on-device.</td>
    <td>Shop assistant: missing booking details collected on-device before the cloud live check.</td>
  </tr>
</table>

The town guide also exposes a public read-only MCP endpoint at `/api/mcp`
(`list_town_shops`, `query_shop_facts`, `search_local_events`) so external agents
can inspect published neighborhood facts without touching reservations.
Shop facts use one schema.org vocabulary ([`hybrid/schema-org.js`](hybrid/schema-org.js)):
`query_shop_facts` returns JSON-LD with the published business type, or
`LocalBusiness` when the type is unknown. On-device prompts and public
storefront home pages use the same vocabulary. Date-specific hours override
weekly hours, and menus, retail goods, and services retain their types.
Published list prices are included as `Offer`s, so Gemini Nano can quote a
listed price on-device; questions about totals, budgets or payment
go to the cloud, and booking prices stay with the shop's deterministic tools.

With operator access configured, the judge invitation opens the Gemihub town
administration interface. Operators can send a shop invitation, and invited
owners can use Gemihub's conversational shop builder. See the
[deployment guide](infra/hybrid/README.md) for the Hybrid operator setup.

New runtime code: [`hybrid/`](hybrid/) and [`scripts/town-mcp.mjs`](scripts/town-mcp.mjs),
with regression tests in [`tests/hybrid.test.mjs`](tests/hybrid.test.mjs).
Run `bash infra/hybrid/deploy.sh` from any authorized workstation to update
the Hybrid demo. See the [deployment guide](infra/hybrid/README.md) for setup.

Submission materials: [Devpost project page](https://devpost.com/software/gemihub-hybrid),
[YouTube demo video](https://youtu.be/99IUa0O0-0I),
[English description](docs/submission/description.md),
[thumbnail](docs/submission/thumbnail.png), and
[real-browser screenshots](docs/submission/evidence/).

### What Was Built for #BuildHybridAI 2026

```mermaid
flowchart LR
  Q["Visitor question"] --> P{"hybrid/policy.js"}
  P -->|"hours, menu, listed price,<br/>missing booking details"| N["Gemini Nano<br/>on-device"]
  P -->|"comparisons, follow-ups, totals,<br/>allergies, availability, booking"| C["Gemini 3.5 Flash-Lite<br/>cloud (ONLY_IN_CLOUD)"]
  C --> T["Shop MCP tools<br/>deterministic booking"]
  F[("Published shop facts<br/>schema.org JSON-LD")] --> N
  F --> H["Storefront page head"]
  F --> M["Town MCP /api/mcp"]
```

| Area | Existing in `gemihub` | Built during #BuildHybridAI 2026 |
| --- | --- | --- |
| Storefront & Booking | Conversational storefront builder, deterministic reservation ledger, availability checks, and booking confirmation | Preserved as the authoritative booking backend |
| Visitor Text AI | — | Firebase AI Logic (`hybrid/`) with `PREFER_ON_DEVICE` / `ONLY_ON_DEVICE` / `ONLY_IN_CLOUD`, startup availability probe, background warm-up, and streaming, with no visitor API key |
| Routing & Slot Preflight | — | 3-tier policy engine (`hybrid/policy.js`) with Gemini Nano JSON Schema (`DECISION_SCHEMA`, `BOOKING_PREFLIGHT_SCHEMA`), Remote Config bounds, and a per-tab cloud call cap |
| Judge UX & Observability | — | Inline per-message inference telemetry pills, one-click verification chips, App Check protection, and diagnostics log |
| Town Federation | — | Town-guide portal, per-shop read-only MCP integration, and the public town-guide read-only MCP endpoint (`/api/mcp`) |
| Offline Guide | — | Downloadable Nakazakicho pack (`offline/`) with a PMTiles basemap from OpenStreetMap and on-device saved-guide Q&A |

---

## Key Features

- **Conversational Storefront Builder (`apps/shop/`)**  
  Restaurants, craft & stationery stores, salons, and other local businesses can generate and update custom-designed websites, menus, and booking flows using natural language and photos.
- **Town-Guide AI × Distributed Shop AIs**  
  Given combined visitor constraints (date/time, party size, dietary restrictions, follow-up stops, etc.), the town-guide AI queries participating shops' read-only MCP agents upon user confirmation, compares availability and offerings, and suggests a multi-stop route.
- **Multilingual Guidance & Dictation**  
  Visitors can ask the town guide and individual shop AIs in English or Japanese, by typing or by dictating with the microphone.
- **Local Document Retrieval (PDF, Markdown, etc.)**  
  Town operators can upload and publish local notices, public facility guides, and event flyers (such as local festival PDFs) so the portal can answer community questions with source citations.
- **Firebase Hybrid Text AI**
  The submission's visitor text experience runs through Firebase AI Logic without API key entry.

---

## Take Nakazakicho offline

In **Ask the town guide**, select **Download Nakazakicho** over Wi-Fi or mobile data. Review the area and download size, then select **Start download**. The map, pins, shop details and search work without an account or an AI model. The three fictional demo restaurants have illustrative pins.

- **Open the guide.** The usual homepage opens the online guide when connected. If you’re offline or the server takes more than five seconds to respond, it opens your saved guide at the same URL. To browse the saved copy while connected, choose **Open saved town** (`/saved/nakazaki/`). Its header shows the date and time of the shop information in Japan time. **← Back to town guide** returns to the online guide in the same tab when connected.
- **Check for updates.** Opening the saved guide does not check for updates. While connected, select **Check for updates**. The dialog tells you whether your copy is current. If an update is available, it shows the download size and waits for **Start download**. You can keep using the previous version if the update fails. **Remove from device** deletes the saved copy.
- **Ask about shops offline.** Separately, set up Gemini Nano in desktop Chrome on a supported computer. Ask “Which cafés are open on Sunday evening?” Nano interprets the question, and the guide checks saved hours and exceptions in Osaka time. The online chat also uses saved facts for standalone shop questions and shows their snapshot time. Offline questions use only the on-device model.

### Publish another town

Sign in to `/judge/admin/` with the operator Google account. Under **Town guides → Choose a town → Add a new town**, enter the display name and permanent ID (for example, `tenma`). Upload a labelled, OpenStreetMap-derived raster PMTiles v3 file, select the published shops to include, and choose **Publish town guide**. To place a shop pin, enter its latitude and longitude in the shop editor.

The public guide appears at `/?town=tenma` and the saved guide at `/saved/tenma/`. The main guide at `/` lists all shops. Choose Nakazakicho to open `/?town=nakazaki`, or use `/saved/nakazaki/` for its saved guide. Each guide has its own download, updates and removal. On-device questions use the current town’s saved directory.

[Map build and verification](offline/README.md)

## Core Stack

- **Google Gemini API**
  - Hybrid visitor text: Firebase AI Logic, Gemini Nano / `gemini-3.5-flash-lite`
  - Live voice interaction (inherited; off in this deployment): `gemini-3.8-live`
  - Storefront/theme and page HTML/CSS generation: `gemini-4-argon`
  - Visual review and genre classification support
- **Open Agentic Web** (built on [agentify-website](https://github.com/cognizant-ai-labs/agentic-web))  
  Decentralized federation between the town portal and individual shop agents
- **Runtime & Frontend**  
  Node.js 24+ / TypeScript / React 19 / Vite (npm workspaces monorepo)

---

## Repository Structure

| Path | Purpose |
| --- | --- |
| `site/` | Town-guide portal (public frontend and parent agent manifest/network) |
| `apps/shop/` | Storefront builder, owner admin, and shop AI app (see [apps/shop/README.md](apps/shop/README.md)) |
| `admin/` | Portal operator server (shop directory, local document uploads, AI page editor) |
| `scripts/` | Build scripts and combined local demo runner |
| `docs/` / `specs/` | Architecture notes, setup guides, and feature specifications |

---

## Quick Start

### Prerequisites
- **Node.js 24+**

### 1. Install, Build & Test

```sh
npm ci
cp .env.example .env   # Set GEMINI_API_KEY and optional settings as needed
npm run build
npm test
```

### 2. Run the Combined Local Demo

Launch the town portal, portal admin server, and 3 demo restaurant storefronts together:

```sh
npm run dev:demo
```

Default local endpoints:
- Town-guide portal: **http://localhost:8090/**
- Portal admin UI: **http://localhost:8091/**
- Shop demo app: **http://127.0.0.1:3000/**

> Override ports via `FINDER_PORT`, `ADMIN_PORT`, and `SHOP_PORT` (`Ctrl+C` stops all processes).

---

## Common Commands

| Command | Description |
| --- | --- |
| `npm run seed:hybrid-registry` | Replace the shop registry and public facts with the three fictional shops |
| `npm run build` | Build the town portal, admin UI, and shop app |
| `npm run check` | Run type and build checks across workspaces |
| `npm test` | Run unit tests for both the portal and shop app |
| `npm start` | Start only the town portal (`http://localhost:8090/`) |
| `npm run admin` | Start only the portal admin server (`http://127.0.0.1:8091/`) |
| `npm run start:shop` / `npm run dev:shop` | Start / dev-watch only the shop app |
| `npm run storybook` | Launch Storybook for portal and storefront UI |
| `npm run dev:demo` | Launch the combined portal, admin, and demo shop servers |

---

## Documentation

- Shop app details: [apps/shop/README.md](apps/shop/README.md) ([日本語](apps/shop/README_ja.md))
- Authentication & Cloud Storage: [docs/storage-auth.md](docs/storage-auth.md)
- Monorepo overview: [docs/monorepo.md](docs/monorepo.md)
- Specifications: [Shop Introduction](specs/SHOP_INTRODUCTION_SPEC.md) / [Restaurant Booking](specs/restaurant-spec.md) / [Admin UI](specs/ADMIN_SPEC.md)

---

## License

Gemihub Hybrid is distributed under the [Apache License 2.0](LICENSE).
The [original MIT license and copyright notice](LICENSE-MIT) apply to the code
inherited from `takeshy/gemihub-agent`.

Parts of the portal and agent runtime (`site/runtime/` and `vendor/agentify-website/`) incorporate [agentify-website](https://github.com/cognizant-ai-labs/agentic-web) by Cognizant AI Labs under the Apache License 2.0.
See also the [shop app's third-party notices](apps/shop/THIRD_PARTY_NOTICES.md).
