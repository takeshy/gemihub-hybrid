## Inspiration

When I was a student, Nakazakicho in Osaka was a quiet neighborhood of old row houses. Affordable rents drew young creatives, and cafés and small shops opened in those old homes. Over time, Nakazakicho became a popular neighborhood with a culture of its own.

Most of what I see about Nakazakicho online is articles about individual shops. I wondered what would happen if shopkeepers could tell their neighborhood's story together. *Could a website give visitors a sense of what it feels like to walk those streets?*

With AI, an independent shopkeeper can build a website that feels like their own just by having a conversation. A town guide can bring together what each shop chooses to publish and help visitors discover things they might miss when looking up shops one by one.

If every question about opening hours goes to a cloud model, costs can grow with traffic. It's hard for a small shop to budget for traffic it can't predict, especially if the service is misused. On supported devices, AI in the visitor's browser can answer common questions using what the shop has already published. Visitors can find out what they need before they go, without waiting for someone at the shop to reply. That's the kind of town guide I wanted to build.

## What it does

**Gemihub Hybrid is a town guide for independent shops, with an AI assistant on each shop's page.** Shop owners build and publish their storefronts through conversation, and visitors can browse the town guide or chat with any shop's assistant without entering an API key.

- **On-device answers for published facts.** Questions about one shop's published information (hours, address, menu, and dietary labels as listed) run on Gemini Nano in Chrome at no cost to the shop, and fall back to the cloud on browsers without Nano.
- **Three-tier hybrid routing.** Each request goes to one of three tiers based on what it needs: **published facts** about one shop on the device, **reasoning and live data** such as cross-shop comparisons, allergy questions, availability, and bookings in the cloud, and the **saved guide** entirely on the device. For availability and bookings, the cloud uses each shop's own deterministic booking MCP tools.
- **On-device booking preflight.** When Gemini Nano is ready, it collects booking details before any cloud call is made.
- **Voice dictation with on-device tidy-up.** Visitors can dictate questions with the microphone and say “over” to send. When Gemini Nano is ready, it tidies the transcript in `ONLY_ON_DEVICE` mode without sending drafts to the cloud.
- **Inference details on every reply.** Each answer shows where it ran (as reported by the SDK), which model answered, how long it took, why it was routed there, and which MCP tools were called.

### Offline Nakazakicho guide

Visitors can download the neighborhood in one pack: a map we rendered ourselves from OpenStreetMap data, pins, shop details, and opening hours. Choose **Open saved town** to use the downloaded guide without mobile data, even when the device is still connected. The homepage also falls back to the saved guide if the connection drops or the server takes more than five seconds.

Map browsing and search need no AI. With Gemini Nano set up, visitors can also ask questions such as “Which cafés are open on Sunday evening?” entirely on the device.

### Public, read-only Town Guide MCP

On-device prompts, storefront markup for search engines, and the public `/api/mcp` endpoint all use the same schema.org JSON-LD shop facts:

- **Shop type:** `Restaurant`, `HairSalon`, `NailSalon`, or `LocalBusiness`.
- **Hours and prices:** `OpeningHoursSpecification` for regular hours, `specialOpeningHoursSpecification` for exceptions, and `Offer` for published list prices.
- **Public tools:** `list_town_shops`, `query_shop_facts`, and `search_local_events`.

The endpoint is read-only: live availability and bookings stay on each shop's page.

## How we built it

The town guide assistant and each shop's assistant share one routing pipeline on the Firebase AI Logic Web SDK.

### Understanding the request

When available, Gemini Nano classifies the request. For bookings, it extracts the details the visitor has given so far (date, time, and party size) as structured JSON. If something is missing, the app asks for it. On this path, no cloud call happens until a live availability check is possible.

### Choosing where to answer

- **Published facts — `PREFER_ON_DEVICE`.** For a first-turn question about one shop's hours, address, menu, listed prices, or dietary labels, Gemini Nano streams an answer from the shop's published schema.org JSON-LD. Date-specific hours override weekly hours. The limits default to 1,200 characters for the question and 12,000 for the context, adjustable within fixed bounds through Remote Config; oversized requests go to the cloud.

- **Reasoning and live data — `ONLY_IN_CLOUD`.** Gemini 3.5 Flash-Lite handles cross-shop comparisons, community document search, allergy questions, totals and budgets, follow-ups that depend on earlier turns, and availability checks and bookings. Nano can quote a list price or dietary label as published, but it does not calculate a total or judge whether a dish is safe for someone with an allergy. Each shop's own booking tools are the only source of truth for availability, booking price, and confirmation.

- **Saved guide — `ONLY_ON_DEVICE`.** Gemini Nano turns a question into a structured query: which shops, what kind of fact, and which day and time. Code then checks saved hours and date-specific exceptions in Osaka time rather than asking the model to generate an opening time. Offline, the guide declines requests for prices, availability, and bookings and directs visitors to the shop's online page. Online, standalone shop questions can also use saved facts, with the snapshot time shown.

## Challenges we ran into

### Getting the first message to the right model

Chrome needs a user action to download Gemini Nano. Early on, even browsers that already had Nano sent the first turn to the cloud, because the model wasn't loaded yet when the first message arrived. Checking availability at startup, which needs no user action, lets the app load an already-downloaded model right away, while cloud chat stays available during a first-time download.

Each tab allows **40 cloud calls per rolling 10 minutes**. One question may use several calls. On-device answers don't count toward the cap, and when the cap is reached, visitors with Nano can keep asking about a shop's published facts. The cap is designed not to interrupt a typical visit, and making it visible gives visitors a reason to enable on-device AI, where calls are free and unlimited.

### Making on-device chat feel responsive

Chrome had to load Gemini Nano into memory on the first prompt. Once loaded, Nano starts responding quickly, but generating a full reply takes longer than in the cloud. The app now warms up Nano in the background as soon as it is available, keeping an idle session loaded while inference still runs through Firebase AI Logic. Streaming with `generateContentStream` lets visitors start reading before the full reply is ready.

### Serving the map without a tile service

For the offline map, we render the basemap once from OpenStreetMap data into a small PMTiles file. The guide reads it directly from the device's cache instead of requesting tiles from a hosted service.

## Accomplishments that we're proud of

While building Gemihub's storefront builder, I wanted visitors to be able to ask an AI about each shop. Gemini Nano could answer on the visitor's device at no cost to the shop, but I wasn't sure people would download a model just to save a shop money.

**The offline guide gave visitors a reason of their own.** With Nano set up in supported desktop Chrome, visitors can plan before heading out by asking “Which Italian restaurants are open on Sunday at 7 p.m.?” and get an answer from saved shop information without a connection.

On a phone, where Chrome doesn't offer Gemini Nano yet, the same pack works without AI. Visitors save the map, pins, and opening hours over Wi-Fi, then browse and search them without using mobile data. That's useful at a crowded festival, when your phone still shows a signal but pages won't load.

I'm also proud of how the pieces fit together. The cloud cap keeps each shop's costs predictable, on-device answers don't count toward it, and the saved guide only asks the model to turn a question into a structured query while code checks the hours. Nothing in that design is tied to Chrome. Firebase AI Logic offers the same hybrid inference in native Android and iOS apps, so a native app could carry the guide, AI answers included, onto a phone without a connection. So far we've confirmed it in desktop Chrome.

On a real device, Nano answered “What are Robata Akari's opening hours?” from the shop's published JSON-LD, with the first token in 1.9 seconds and the full reply in 4.3 seconds, and the SDK reported it ran on the device. Every question like that is one less cloud request to pay for. I'm proud that a shop owner can build a storefront through conversation and offer visitors an AI assistant without paying for every question.

## What we learned

Free-form natural language makes the app easier to use, whether shopkeepers are setting up a page or visitors are asking questions in their own words. Underneath, clear schemas and a bounded set of facts make a small on-device model like Gemini Nano practical. That structure lets us switch between on-device and cloud models per request and connect separate shop systems together.

Finding the right balance between **what people can ask** and **what the model can answer from published facts** turned out to be the most important part of building a hybrid app.

## What's next for Gemihub Hybrid

- **Connect local partners to the Town Guide MCP endpoint.** Hotels and transit guides could use it to plan across sites. For example, a hotel concierge AI could combine a Nakazakicho café visit and a hair salon appointment into a half-day itinerary based on each shop's published facts.
- **Add on-device multimodal features.** As Chrome's built-in AI matures, visitors could ask questions about a menu photo on their own device.
