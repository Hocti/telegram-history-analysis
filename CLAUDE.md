# TG Stat — Claude Context

A Vite + React + TypeScript + Tailwind web app that analyses Telegram group chat JSON exports.

## Stack

- **pnpm** package manager
- **Vite 6** bundler
- **React 19** + TypeScript
- **Tailwind CSS 3** + PostCSS
- **Recharts 2** for charts
- **ESLint 9** (flat config in `eslint.config.js`)
- **Prettier** — tabs, tabWidth 4 (see `.prettierrc`)

## Commands

```bash
pnpm dev        # dev server
pnpm build      # tsc + vite build
pnpm lint       # eslint
pnpm format     # prettier --write
```

## Project Structure

```
src/
  types.ts                          # All shared TypeScript types
  App.tsx                           # Root: FileUpload ↔ Dashboard switch
  main.tsx                          # React entry point
  index.css                         # Tailwind directives
  utils/
    parseMessages.ts                # Text extraction, isInternetCopy, detectLongSpeeches
    analyzeData.ts                  # analyzeExport() — full data processing
  components/
    FileUpload.tsx                  # Upload UI + drag-drop + "Load Demo"
    Dashboard.tsx                   # Stats header + renders all charts
    charts/
      MessageCountChart.tsx         # Stacked bar: monthly messages per user
      UserActivityChart.tsx         # Line chart: activity over time + low-activity detection
      ReplyMatrix.tsx               # Heatmap table: who replies to whom
      LongSpeechChart.tsx           # Bar chart: long speeches per user per month
public/
  demo.json                         # Copy of data/demo.json served via fetch("/demo.json")
data/
  demo.json                         # Original Telegram export sample
```

## Key Algorithms

### Internet Copy Detection (`isInternetCopy`)
- Message length > 50 chars AND contains `。` → skip from all counts

### Long Speech Detection (`detectLongSpeeches` in `parseMessages.ts`)
- Walk messages sequentially
- A "long speech" = 3+ consecutive messages from the same user, total ≥ 80 chars, with at most 1 interruption by another user
- Internet copies are skipped during traversal
- Counted per user per month → shown in `LongSpeechChart`

### Low Activity Detection (`findLowActivityUsers` in `UserActivityChart.tsx`)
- Per month, compute average message count of all *other* users
- If a user is < 30% of that average for 3+ consecutive months → flagged as "less active since [month]"
- Shown as dashed lines in the activity chart + legend annotation

## Telegram JSON Format

```json
{
  "name": "Group Name",
  "type": "private_supergroup",
  "id": 1234,
  "messages": [
    {
      "id": -999779526,
      "type": "message",
      "date": "2017-06-15T10:21:10",
      "date_unixtime": "1497518470",
      "from": "Display Name",
      "from_id": "user136502419",
      "reply_to_message_id": -999779529,    // optional
      "text": "message text",               // string OR array of {type, text}
      "text_entities": [{ "type": "plain", "text": "..." }]
    }
  ]
}
```

- Only messages with `type === "message"` and a `from_id` are processed
- `text` can be a plain string or an array of entities → `extractText()` normalises both
- `reply_to_message_id` references another message's `id` in the same export

## Styling Notes

- Dark theme throughout: `bg-gray-950` page, `bg-gray-900` cards
- All chart tooltips use `#1f2937` background with `#374151` border
- Color palette constant `COLORS[]` defined in each chart file (10 colours, cycled)
- User display names are truncated to 12 chars in ReplyMatrix column headers
