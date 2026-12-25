import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { Pool } from "pg";

// Point a local Next server and this process at the same disposable Postgres DB.
function localUrl(name, protocols) {
  const url = URL.parse(process.env[name]);
  if (!url || !protocols.includes(url.protocol) ||
      !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
      [...url.searchParams.keys()].some(key => key !== "schema")) {
    throw new Error(`${name} must point to localhost for ownership tests`);
  }
  return url;
}

const { origin } = localUrl("TEST_ORIGIN", ["http:"]);
const database = localUrl("DATABASE_URL", ["postgresql:", "postgres:"]);
const db = new Pool({ connectionString: database.href });
after(() => db.end());

function request(path, cookie = "", method = "GET", body, source = origin) {
  return fetch(origin + path, {
    method,
    redirect: "error",
    headers: { Origin: source, Cookie: cookie, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function json(response) {
  assert.ok(response.ok, `Expected success, received HTTP ${response.status}`);
  return response.json();
}

function session(response) {
  const header = response.headers.getSetCookie().find(c => /;\s*HttpOnly/i.test(c));
  assert.ok(header, "Missing HttpOnly ownership cookie");
  return header.split(";")[0];
}

async function denied(response, allowed = [403, 404]) {
  assert.ok(allowed.includes(response.status), `Expected denial, received HTTP ${response.status}`);
  await response.body?.cancel();
}

async function hiddenPage(path, restaurant) {
  const response = await request(path);
  const html = await response.text();
  // A streamed Next.js notFound() can send its HTTP headers before rendering the 404.
  assert.ok([403, 404].includes(response.status) ||
    (response.status === 200 && html.includes("noindex") && html.includes("404")));
  assert.ok(!html.includes(restaurant), "Private receipt data in a denied response");
}

async function history(cookie, ids = []) {
  const result = await json(await request("/api/bills/by-ids", cookie, "POST", { ids }));
  return result.bills;
}

const pizza = { name: "Pizza", price: 10, quantity: 1 };
async function create(t) {
  const restaurant = `Fixture-${randomUUID()}`;
  const response = await request("/api/bills", "", "POST", {
    restaurant, currency: "USD", items: [pizza], subtotal: 10, total: 10,
  });
  const { id } = await json(response);
  assert.ok(id);
  t.after(() => db.query('DELETE FROM "Bill" WHERE id = $1 AND restaurant = $2', [id, restaurant]));
  const cookie = session(response);
  const path = `/api/bills/${id}`;
  const access = async action => json(await request(path + "/access", cookie, "POST", { action }));
  return { id, path, cookie, restaurant, access };
}

test("the creator can edit and delete, another owner cannot claim a known ID", async (t) => {
  const { id, path, cookie, restaurant } = await create(t);
  const other = await create(t);
  assert.ok((await history(cookie)).some(b => b.id === id && b.isOwner));
  assert.ok(!(await history(other.cookie, [id])).some(b => b.id === id));
  assert.ok(!(await history("", [id])).some(b => b.id === id));
  await denied(await request(path, other.cookie));
  await denied(await request(path, other.cookie, "DELETE"));
  await denied(await request(path, cookie, "PATCH", { tax: 5 }, "https://other.invalid"));
  const bill = await json(await request(path, cookie));
  assert.equal(bill.restaurant, restaurant);
  assert.equal(bill.tax, 0);
  await json(await request(path, cookie, "PATCH", { payerName: "Fixture payer" }));
  assert.equal((await json(await request(path, cookie))).payerName, "Fixture payer");
  assert.ok((await request(path, cookie, "DELETE")).ok);
  await denied(await request(path, cookie), [404]);
});

test("sharing grants read access only, resetting links invalidates both guest pages", async (t) => {
  const { id, path, cookie, access, restaurant } = await create(t);
  const updated = await json(await request(path, cookie, "PATCH", {
    participants: [{ id: "tmp_p_1", name: "May" }],
    items: [{ ...pizza, id: "tmp_item_2", assigneeIds: ["tmp_p_1"] }],
  }));
  const pages = [`/b/${id}/summary`, `/b/${id}/p/${updated.participants[0].id}`];
  const { shareToken } = await access("rotate");
  assert.ok(/^[a-zA-Z0-9_-]{43}$/.test(shareToken));
  const query = "?share=" + encodeURIComponent(shareToken);
  for (const page of pages) {
    await hiddenPage(page, restaurant);
    const response = await request(page + query);
    assert.equal(response.status, 200);
    assert.ok((await response.text()).includes(restaurant));
  }
  await denied(await request(path + query));
  await denied(await request(path + query, "", "PATCH", { tax: 1 }));
  await denied(await request(path + query, "", "DELETE"));
  await denied(await request(path + "/access" + query, "", "POST", { action: "recovery" }));
  const next = await access("rotate");
  assert.ok(next.shareToken && next.shareToken !== shareToken);
  for (const page of pages) {
    await hiddenPage(page + query, restaurant);
    const response = await request(page + "?share=" + encodeURIComponent(next.shareToken));
    assert.equal(response.status, 200);
    await response.body.cancel();
  }
});

test("only the latest recovery link grants a second session, exactly once", async (t) => {
  const { id, access, cookie, path } = await create(t);
  const redeem = token => request("/api/recover", "", "POST", { token });
  const expired = await access("recovery");
  await db.query('UPDATE "BillAccess" SET "recoveryExpires" = CURRENT_TIMESTAMP - interval \'1 hour\' WHERE "billId" = $1', [id]);
  await denied(await redeem(expired.token), [400, 404, 410]);
  const previous = await access("recovery");
  const { token } = await access("recovery");
  assert.ok(token && previous.token && token !== previous.token);
  await denied(await redeem(previous.token), [400, 404, 410]);
  const attempts = await Promise.all([redeem(token), redeem(token)]);
  const success = attempts.filter(r => r.ok);
  assert.equal(success.length, 1);
  await denied(attempts.find(r => !r.ok), [400, 404, 410]);
  assert.equal((await json(success[0])).id, id);
  const recovered = session(success[0]);
  assert.ok(cookie !== recovered);
  await json(await request(path, recovered, "PATCH", { payerName: "Second device" }));
  assert.equal((await json(await request(path, cookie))).payerName, "Second device");
});

test("an expired session loses owner access without deleting the bill", async (t) => {
  const { id, cookie, path } = await create(t);
  const result = await db.query(
    'UPDATE "BillOwner" SET "expiresAt" = CURRENT_TIMESTAMP - interval \'1 hour\' WHERE "billId" = $1',
    [id],
  );
  assert.equal(result.rowCount, 1);
  await denied(await request(path, cookie));
  await denied(await request(path, cookie, "PATCH", { tax: 1 }));
  await denied(await request(path, cookie, "DELETE"));
  await denied(await request(path + "/access", cookie, "POST", { action: "recovery" }));
  assert.ok(!(await history(cookie, [id])).some(b => b.id === id));
  assert.equal((await db.query('SELECT 1 FROM "Bill" WHERE id = $1', [id])).rowCount, 1);
});

test("pre-migration bills keep their original links without acquiring an owner", async (t) => {
  const id = randomUUID();
  const pid = randomUUID();
  const restaurant = `Legacy-${id}`;
  await db.query(
    'INSERT INTO "Bill" (id, restaurant, subtotal, total, "updatedAt") VALUES ($1,$2,10,10,now())',
    [id, restaurant],
  );
  t.after(() => db.query('DELETE FROM "Bill" WHERE id = $1 AND restaurant = $2', [id, restaurant]));
  await db.query('INSERT INTO "Participant" (id,"billId",name) VALUES ($1,$2,$3)', [pid, id, "Kai"]);
  for (const page of [`/b/${id}/summary`, `/b/${id}/p/${pid}`]) {
    const response = await request(page);
    assert.equal(response.status, 200);
    assert.ok((await response.text()).includes(restaurant));
  }
  const entry = (await history("", [id])).find(b => b.id === id);
  assert.equal(entry?.isOwner, false);
  const { cookie } = await create(t);
  const path = `/api/bills/${id}`;
  await denied(await request(path, cookie, "PATCH", { total: 0, tax: 1 }));
  await denied(await request(path, cookie, "DELETE"));
  await denied(await request(path + "/access", cookie, "POST", { action: "recovery" }));
});
