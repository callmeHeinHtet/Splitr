export function databaseUrl() {
  return process.env.DATABASE_URL?.trim();
}

export function storageUnavailable() {
  return Response.json(
    { error: "Bill storage is unavailable. Uploads and edits are disabled." },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}
