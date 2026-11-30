# Real-device inference log

Results observed in a real Chrome browser on the public demo. Automated tests
use mocked inference and are recorded separately; nothing here is inferred from
the requested inference mode. Each entry copies the reply and the telemetry pill
the page showed, which reports the SDK's actual `inferenceSource`.

## 2026-11-28 (JST): opening hours from schema.org JSON-LD

- Deployed commit: `587969c` (shop facts passed to Gemini Nano as schema.org
  JSON-LD, including `openingHoursSpecification`).
- Page: https://hybrid.gemihub.net/s/akari/
- Question: "What are Robata Akari's opening hours?"
- Reply: "Robata Akari is open from 17:00 to 23:30 on Sunday through Saturday."
  with the link https://hybrid.gemihub.net/s/akari/
- Telemetry pill: `⚡ On-device · Gemini Nano · 4,278 ms (first token 1,933 ms) ·
  published_shop_facts (2,113 / 12,000 chars)`
- Check: the hours match the published JSON-LD (`17:00`–`23:30`, every day).
- Not recorded: Chrome version, operating system and device model.

## 2026-11-30 (JST) — town event search latency

Headless Chromium used the public Hybrid demo and its real Firebase AI Logic service.
For the candidate, Playwright served the changed browser scripts in the test tab.
The deployed application and its published notices were unchanged by these tests.
Timing starts at Send and ends when the completed answer is visible, after the transient progress indicator disappears.

| Version | Published notices presented to the browser | Send to visible answer |
| --- | --- | --- |
| Deployed keyword search | 1 | 5.80 s |
| Candidate | 1 | 4.90 s, 4.53 s |
| Candidate | 1 published notice and 9 synthetic park maintenance records | 5.74 s |
| Candidate | 1 published notice and 49 synthetic park maintenance records | 5.76 s, 6.08 s |

The question was “今週末、中崎町で何か学べる集まりはありますか？”.
Every run found the fictional December 5 flyer workshop and identified it as a demo.
With 10 and 50 documents the SDK-backed cloud answer showed the document search tool.
In the second 50-document run the provider returned a tool call with the workshop’s published ID in `documentIds`.
A separate question about December 12 returned the published December 5 date and rejected the requested date in 4.17 s.
Each answer badge showed Cloud and gemini-3.5-flash-lite. These individual observations use a small notice and short synthetic records.
