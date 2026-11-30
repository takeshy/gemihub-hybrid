## Inspiration

When I was a student, Nakazakicho in Osaka was a quiet neighborhood of old row houses. Affordable rents drew young creatives, and cafés and small shops opened in those old homes. Over time, Nakazakicho became a popular neighborhood with a culture of its own.

Most of what I see about Nakazakicho online is articles about individual shops. I wondered what would happen if shopkeepers could tell their neighborhood's story together. Could a website give visitors a sense of what it feels like to walk those streets?

With AI, an independent shopkeeper can build a website that feels like their own just by having a conversation. A town guide can bring together what each shop chooses to publish and help visitors discover things they might miss when looking up shops one by one.

If every question about opening hours goes to a cloud model, costs can grow with traffic. It's hard for a small shop to budget for traffic it can't predict, especially if the service is misused. On supported devices, AI in the visitor's browser can answer common questions using what the shop has already published. Visitors can find out what they need before they go, without waiting for someone at the shop to reply. That's the kind of town guide I wanted to build.

## What it does

Gemihub Hybrid is a town guide for independent shops, with an AI assistant on each shop's page. Shop owners build and publish their storefronts through conversation, and visitors can browse the town guide or chat with any shop's assistant without entering an API key.

- **On-device answers for published facts.** Questions about one shop's published information (hours, address, menu, and dietary labels as listed) run on Gemini Nano in Chrome at no cost to the shop, and fall back to the cloud on browsers without Nano.
- **Three-tier hybrid routing.** Each request goes to one of three tiers based on what it needs:
  - **On the device:** published facts about a single shop.
  - **In the cloud:** reasoning and live data, such as cross-shop comparisons, allergy questions, availability, and bookings. For availability and bookings, the cloud uses each shop's own deterministic booking MCP tools.
  - **Saved guide, fully on the device:** questions answered from the downloaded town pack, even without a connection.
- **On-device booking preflight.** When Gemini Nano is ready, it collects booking details before any cloud call is made.
- **Voice dictation with on-device tidy-up.** Visitors can dictate questions with the microphone and say "over" to send. When Gemini Nano is ready, it tidies the transcript in `ONLY_ON_DEVICE` mode without sending drafts to the cloud.
- **Inference details on every reply.** Each answer shows where it ran (as reported by the SDK), which model answered, how long it took, why it was routed there, and which MCP tools were called.

### Offline Nakazakicho guide

Visitors can download the neighborhood in one pack: a map I rendered myself from OpenStreetMap data, pins, shop details, and opening hours. Choose **Open saved town** to use the downloaded guide without mobile data, even when the device is still connected — handy on a crowded network or a tight data plan. The homepage also falls back to the saved guide if the connection drops or the server takes more than five seconds.

Map browsing and search need no AI. With Gemini Nano set up, visitors can also ask questions such as "Which restaurants are open on Sunday evening?" entirely on the device.

### Public, read-only Town Guide MCP

On-device prompts, storefront markup for search engines, and the public `/api/mcp` endpoint all use the same schema.org JSON-LD shop facts:

- **Shop type:** `Restaurant`, `HairSalon`, `NailSalon`, or `LocalBusiness`.
- **Hours and prices:** `OpeningHoursSpecification` for regular hours, `specialOpeningHoursSpecification` for exceptions, and `Offer` for published list prices.
- **Public tools:** `list_town_shops`, `query_shop_facts`, and `search_local_events`.

The endpoint is read-only: live availability and bookings stay on each shop's page.

## How we built it

The town guide assistant and each shop's assistant share one routing pipeline on the Firebase AI Logic Web SDK. Firebase App Check (reCAPTCHA Enterprise, limited-use tokens) guards every cloud call, and Remote Config tunes routing thresholds without a redeploy.

### Understanding the request

When available, Gemini Nano classifies the request. For bookings, it extracts the details the visitor has given so far (date, time, and party size) as structured JSON. If something is missing, the app asks for it. On this path, no cloud call happens until a live availability check is possible.

### Choosing where to answer

**Published facts — `PREFER_ON_DEVICE`.** For a first-turn question about one shop's hours, address, menu, listed prices, or dietary labels, Gemini Nano streams an answer from the shop's published schema.org JSON-LD. Date-specific hours override weekly hours. The limits default to 1,200 characters for the question and 12,000 for the context, adjustable within fixed bounds through Remote Config; oversized requests go to the cloud.

**Reasoning and live data — `ONLY_IN_CLOUD`.** Gemini 3.5 Flash-Lite handles cross-shop comparisons, community document search, allergy questions, totals and budgets, follow-ups that depend on earlier turns, and availability checks and bookings. Nano can quote a list price or dietary label as published, but it does not calculate a total or judge whether a dish is safe for someone with an allergy. Each shop's own booking tools are the only source of truth for availability, booking price, and confirmation.

**Saved guide — `ONLY_ON_DEVICE`.** Gemini Nano turns a question into a structured query: which shops, what kind of fact, and which day and time. Code then checks saved hours and date-specific exceptions in Osaka time rather than asking the model to generate an opening time. Offline, the guide declines requests for prices, availability, and bookings and directs visitors to the shop's online page. Online, standalone shop questions can also use saved facts, with the snapshot time shown.

## Challenges we ran into

### Getting the first message to the right model

Chrome needs a user action to download Gemini Nano. Early on, even browsers that already had Nano sent the first turn to the cloud, because the model wasn't loaded yet when the first message arrived. Checking availability at startup, which needs no user action, lets the app load an already-downloaded model right away, while cloud chat stays available during a first-time download.

### Keeping cloud costs bounded

Each tab allows 40 cloud calls per rolling 10 minutes, and a single question may use several calls. On-device answers don't count toward the cap, so when it's reached, visitors with Nano can keep asking about a shop's published facts. The cap is sized not to interrupt a typical visit, and showing it on screen gives visitors their own reason to enable on-device AI, where questions are free and unlimited.

That cap is a visitor-facing budget, not the security boundary. Cloud requests go through Firebase AI Logic with App Check enforced: each call carries a limited-use reCAPTCHA Enterprise token, so requests that don't come from the genuine app, or that replay a captured token, are rejected before they reach Gemini. On the server side, AI Logic's per-user rate limit is lowered from the default 100 to 40 generation requests per minute.

### Making on-device chat feel responsive

Chrome has to load Gemini Nano into memory on the first prompt. Once loaded, Nano starts responding quickly, but generating a full reply takes longer than in the cloud. The app now warms up Nano in the background as soon as it is available, keeping an idle session loaded while inference still runs through Firebase AI Logic. Streaming with `generateContentStream` lets visitors start reading before the full reply is ready. On a real device, Nano answered "What are Robata Akari's opening hours?" from the shop's published JSON-LD, with the first token in 1.9 seconds and the full reply in 4.3 seconds, and the SDK reported it ran on the device.

### Serving the map without a tile service

For the offline map, I render the basemap once from OpenStreetMap data into a small PMTiles file. The guide reads it directly from the device's cache instead of requesting tiles from a hosted service.

## Accomplishments that we're proud of

**One source of truth, three consumers.** Each shop publishes a single schema.org JSON-LD record, and that same record grounds Gemini Nano's on-device answers, provides structured markup for search engines, and backs the public Town Guide MCP endpoint. A shopkeeper updates their page once through conversation, and visitors, search engines, and partner AIs all see the same facts.

**Giving visitors their own reasons to go on-device.** While building the storefront builder, I wanted visitors to be able to ask an AI about each shop. Gemini Nano could answer on the visitor's device at no cost to the shop, but I wasn't sure people would download a model just to save a shop money. The offline guide and the visible cloud usage limit gave visitors reasons of their own. They can save Nakazakicho's map and shop information over Wi-Fi before heading out, then open the saved guide without using mobile data. That helps at a crowded festival, when your phone still shows signal bars but pages won't load, and it helps students and others on a limited data plan who would rather not spend their allowance looking up shops.

**Ready for phones.** The saved map and shop search work without Nano. With Nano set up in supported desktop Chrome, visitors can also ask "Which Italian restaurants are open on Sunday at 7 p.m.?" and get an answer from saved shop information without a connection. Chrome on phones can't run Gemini Nano yet, but the pieces are in place, and a native app is the next step (see What's next).

Every question Nano answers is one less cloud request a shop has to pay for.

## What we learned

I learned that natural language works on both sides. Shopkeepers can describe the site they want in their own words, and visitors can ask questions the same way. What makes this work behind the scenes is structure. Once published shop information goes into a shared schema, Gemini Nano has a reliable set of facts to work with, and it can answer “What time does this shop close?” from them. A question like “Is there a table for four at 7 p.m.?” needs live data, so it goes to the cloud, which checks the shop’s booking system.

The hardest part was designing data structures that hold up to free-form natural language, so shopkeepers can register their information in their own words and Nano can still answer visitors' questions reliably.

## What's next for Gemihub Hybrid

- **Bring Gemini Nano to phones with a native app.** This is the next step. Chrome on phones can't run Gemini Nano yet, but a native app can use on-device Gemini Nano on supported Android devices first. Visitors could then ask about shops on their own phone, even with no connection, and take the cost of those questions off the shop. The schema.org shop facts, the routing rules, and the saved town pack carry over unchanged.
- **Connect local partners to the Town Guide MCP endpoint.** Hotels and transit guides could use it to plan across sites. For example, a hotel concierge AI could combine a Nakazakicho café visit and a hair salon appointment into a half-day itinerary based on each shop's published facts.
- **Add on-device multimodal features.** As Chrome's built-in AI matures, visitors could ask questions about a menu photo on their own device.
