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

## Checks and limitations

[GitHub Actions](.github/workflows/ci.yml) runs tests, ESLint with zero warnings allowed and a preview build without database credentials on pull requests and pushes to `main`. The build generates the Prisma client and checks TypeScript. Migrations are a separate step.

Vercel previews without a database show the fictional dinner above. Bill and upload endpoints return HTTP 503. Production deployments require `DATABASE_URL`.

- The [browser’s ownership list](src/lib/ownership.ts) controls which editing tools appear. There is no server-side owner verification. Treat shared links as private and leave sensitive information out of the demo.
- Each bill has a single currency. The editor recalculates totals from items, tax and tip. Check discounts manually.
