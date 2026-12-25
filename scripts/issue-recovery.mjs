// For an operator who has verified ownership independently. Never expose this as an API.
import { createHash, randomBytes } from "node:crypto";
import { Client } from "pg";

const [billId, site, confirmation] = process.argv.slice(2);
const url = URL.parse(site);
const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!billId || !url || url.origin !== site || !connectionString || confirmation !== "--verified" ||
    !(url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)))) {
  throw new Error("Supply a bill ID, the Splitr origin and --verified only after confirming ownership.");
}
const db = new Client({ connectionString });
const token = randomBytes(32).toString("base64url");
const hash = createHash("sha256").update(token).digest("hex");
await db.connect();
try {
  // Keep an existing sharing policy. Never reopen previously revoked links.
  const { rowCount } = await db.query(`
    INSERT INTO "BillAccess" ("billId", "shareToken", "legacyLinks", "recoveryHash", "recoveryExpires")
    SELECT id, $2, TRUE, $3, (now() AT TIME ZONE 'UTC') + interval '15 minutes'
    FROM "Bill" WHERE id = $1
    ON CONFLICT ("billId") DO UPDATE SET
      "recoveryHash" = EXCLUDED."recoveryHash", "recoveryExpires" = EXCLUDED."recoveryExpires"
  `, [billId, randomBytes(32).toString("base64url"), hash]);
  if (!rowCount) throw new Error("Bill not found.");
  console.log(site + "/recover#" + token);
} finally {
  await db.end();
}
