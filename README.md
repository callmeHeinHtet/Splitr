# Splitr

[Open the live app](https://splitr-omega-hazel.vercel.app/) · [See the split calculator](src/lib/split.ts) · [Run the examples](tests/split.test.mjs)

<img align="right" src="docs/splitr.webp" alt="Splitr on a phone with camera and gallery upload options" width="198">

**One person paid for dinner. How much does each friend owe?** Splitr reads a receipt photo, lets the group assign dishes, and creates an itemized link for each diner. Nobody needs an account.

### A dinner for two

May ordered $12 noodles. May and Kai shared two $3 teas. Splitr divides the tea equally, then allocates the $1.80 tax and $3.60 tip in proportion to what each person ordered.

| Diner | Items | Tax | Tip | Owes |
| --- | ---: | ---: | ---: | ---: |
| May | $15.00 | $1.50 | $3.00 | **$19.50** |
| Kai | $3.00 | $0.30 | $0.60 | **$3.90** |

The [first test](tests/split.test.mjs) runs this exact example against the same function the app uses.

<br clear="right">

## How it works

- **Reading receipts.** The [upload route](src/app/api/parse/route.ts) passes the photo to Gemini. The Vercel AI SDK validates the response against a [Zod schema](src/types/receipt.ts). The [parser](src/lib/ai.ts) tries another model on overload or quota errors. Review the extracted prices before sharing.
- **Saving edits.** The [editor](src/app/b/%5Bid%5D/BillEditor.tsx) updates immediately and waits 350 ms after an edit to save. A second edit during a request queues a follow-up save. Prisma stores the bill, diners and item assignments in [PostgreSQL](prisma/schema.prisma).
- **Rounding.** Splitr divides each line in the currency’s smallest unit. A $10 pizza shared by three diners costs $3.34, $3.33 and $3.33. Anyone who skipped it pays nothing for it. Splitr carries fractions across shared lines and breaks ties by diner ID. Tax and tip wait until someone has a positive item balance.
- **Sharing a bill.** Each diner gets a link to their breakdown. Splitr can [prepare a payment link](src/lib/pay-links.ts) for services such as Venmo or PayPal. The person who paid for dinner marks repayments manually.

## Try it locally

For the calculator alone, use Node.js 24 and run `npm test`. These tests need no database, API key or package install.

For the full Next.js app, create an empty local PostgreSQL database named `splitr` and clone the repository.

```sh
git clone https://github.com/callmeHeinHtet/Splitr.git
cd Splitr
```

Create an untracked `.env.local` at the repository root.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Connection string for your local database, such as `postgresql://localhost:5432/splitr`. Include your local credentials if required. |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Gemini API key for receipt uploads. |
| `DIRECT_URL` | Optional direct connection to the same database for migrations if the application URL uses a pooler. |

```sh
npm ci
npx prisma migrate deploy
npm run dev
```

Open [localhost:3000](http://localhost:3000). Use a fictional receipt for the demo. Uploads go to Gemini and the extracted bill is saved in PostgreSQL.

## Who can edit a bill?

Creating a bill grants this browser a 180-day HttpOnly owner cookie. The server checks each bill against an unexpired grant before showing the editor, saving changes or deleting it. The browser history list can help find older bookmarks. It cannot grant ownership.

- **Guests** can read a split using a group or personal link. Both link types grant read access to that bill. Reset guest links on the summary to invalidate all previous guest URLs.
- **A second device** can use a private recovery link from the owner’s summary. The link works once, expires in 15 minutes and replaces the previous recovery link. The original device keeps its access. Send this link only to a trusted device.
- **Older bills** retain their original read-only URLs. An operator must verify the original creator independently before issuing a private recovery link. A bill ID or shared link alone is insufficient. From a private terminal with the database connection set, run `node scripts/issue-recovery.mjs BILL_ID https://your-splitr-host.example --verified`. Keep the output private. The owner can reset old guest URLs after recovery.

Run migrations as the database owner. The application connects directly to PostgreSQL. Row-level security blocks direct browser access via Supabase’s Data API.

## Checks and limitations

[GitHub Actions](.github/workflows/ci.yml) runs tests, ESLint with zero warnings allowed and a preview build without database credentials on pull requests and pushes to `main`. The build generates the Prisma client and checks TypeScript. Migrations are a separate step.

Vercel previews without a database show the fictional dinner above. Bill and upload endpoints return HTTP 503. Production deployments require `DATABASE_URL`.

- [Ownership tests](tests/integration/ownership.test.mjs) run against a temporary PostgreSQL service in CI. They cover expired sessions, guest permissions, recovery races and legacy links.
- Each bill has a single currency. The editor recalculates totals from items, tax and tip. Check discounts manually.
