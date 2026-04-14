# Telegram History Analysis

A browser-based tool for visualising Telegram group chat history exported as JSON.

**Live demo:** https://hocti.github.io/telegram-history-analysis/

## Features

- **Message Count Chart** — stacked bar chart of monthly messages per user
- **User Activity Chart** — line chart of activity over time with automatic low-activity detection (dashed lines for users who went quiet)
- **Reply Matrix** — heatmap showing who replies to whom
- **Long Speech Chart** — bar chart counting "long speeches" (3+ consecutive messages, ≥ 80 chars) per user per month
- **Internet Copy Detection** — messages containing `。` over 50 chars are excluded from all counts
- Drag-and-drop JSON upload or try the built-in demo

## Usage

1. Open the [live site](https://hocti.github.io/telegram-history-analysis/)
2. Export your Telegram group chat: **Settings → Export chat history → JSON format**
3. Drop `result.json` onto the upload area, or click to browse
4. Explore the charts

No data is uploaded — everything runs in your browser.

## Running Locally

Requires [Node.js](https://nodejs.org/) and [pnpm](https://pnpm.io/).

```bash
pnpm install
pnpm dev
```

Open http://localhost:5173

```bash
pnpm build    # production build
pnpm lint     # ESLint
pnpm format   # Prettier
```

## Tech Stack

- [Vite 6](https://vitejs.dev/) + [React 19](https://react.dev/) + TypeScript
- [Tailwind CSS 3](https://tailwindcss.com/)
- [Recharts 2](https://recharts.org/)

## Telegram Export Format

The tool expects the `result.json` file from Telegram Desktop's export feature:

```json
{
  "name": "Group Name",
  "messages": [
    {
      "id": 123,
      "type": "message",
      "date": "2024-01-15T10:21:10",
      "from": "Display Name",
      "from_id": "user136502419",
      "text": "Hello!"
    }
  ]
}
```

## License

MIT
