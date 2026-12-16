# YouTube Research Skills (TubeLab-free)

CreatorPilot includes 17 practical research workflows inspired by the public MIT-licensed TubeLabHQ YouTube Research Skills project. The workflows are implemented natively in this repository; the original TubeLab MCP is not installed or called.

## Runtime
- YouTube Data API v3 supplies public channel/video metadata, search results and available public comments.
- Gemini (`GEMINI_API_KEY`, optionally `GEMINI_MODEL`) interprets the collected evidence and returns structured research reports.
- Existing Google OAuth YouTube read-only access can be used for authenticated requests. Otherwise configure `YOUTUBE_API_KEY` for public API lookups.
- No TubeLab account, API key, MCP server, subscription or credits are used.

## Workflows
Niche scout: niche-finder, niche-bending, niche-watchlist.
Validator: niche-validator.
Trend analyst: trend-report.
Script analyst: script-breakdown.
Packaging: title-formulas, thumbnail-concepts.
Monetization: revenue-maxxing, sponsor-prospecting, creator-prospecting.
Channel strategy: roast-channel, audit-channel-risk, reverse-engineer-channel, reverse-engineer-niche.
Audience research: comment-mining.
Ideas: video-ideation.

## API
- `GET /api/ai/research-skills` lists available workflows.
- `POST /api/ai/research-skills/run` accepts `skillId`, and one of `topic`, `channel`, `videoUrl`, optional `transcript` and `language`.

Both routes require an authenticated app session.

## Important source limitations
- YouTube Data API exposes public metadata and available comments; it does not provide a general public transcript endpoint. For reliable script breakdown, provide a transcript or use an authorized transcript source.
- Public channel/video metadata is not private YouTube Analytics. Private watch time, CTR, retention, revenue, RPM, audience demographics and exact sponsor spend must not be inferred.
- Search returns a bounded sample, not every video on YouTube. Niche watchlists need saved snapshots over time to calculate real deltas.
- Gemini may analyze only the content it can access. Similarity/risk analysis is advisory, not Content ID, legal advice, or a guarantee of YouTube monetization outcomes.
- API quota limits and Gemini usage/billing still apply; "TubeLab-free" does not mean all Google API usage is unlimited or necessarily free.

## Implementation
- `server/researchSkills.ts`: workflow catalogue and instructions.
- `server/youtubeService.ts`: public search and comment retrieval.
- `server/geminiService.ts`: Gemini-native structured report generation.
- `server.ts`: authenticated API endpoints.
- `src/pages/AiAssistantPage.tsx`: bilingual skill launcher.
