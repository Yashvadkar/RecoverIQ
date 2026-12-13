import fs from "node:fs";
import path from "node:path";

const REPO = "honyalkarshubham07-byte/RecoverIQ";
const BRANCH = "main";
const ROOT = process.cwd();
const MIGRATIONS_DIR = path.join(ROOT, "supabase", "migrations");
const DB_TYPES_PATH = path.join(ROOT, "shared", "database.types.ts");
const MANIFEST_PATH = path.join(ROOT, "shared", "backend-sync-manifest.json");

const HEADERS = { "User-Agent": "RecoverIQ-Sync" };

async function fetchJson(url) {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function fetchText(url) {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

async function run() {
  const repoMeta = await fetchJson(`https://api.github.com/repos/${REPO}`);
  const branch = repoMeta.default_branch || BRANCH;
  const commits = await fetchJson(`https://api.github.com/repos/${REPO}/commits?sha=${branch}&per_page=1`);
  const headSha = commits[0]?.sha ?? "unknown";
  const tree = await fetchJson(`https://api.github.com/repos/${REPO}/git/trees/${branch}?recursive=1`);

  const migrationBlobs = (tree.tree || [])
    .filter((n) => n.type === "blob" && /^supabase\/migrations\/\d+_.*\.sql$/.test(n.path))
    .sort((a, b) => a.path.localeCompare(b.path));

  fs.mkdirSync(MIGRATIONS_DIR, { recursive: true });
  const syncedMigrations = [];

  for (const item of migrationBlobs) {
    const fileName = path.basename(item.path);
    const rawUrl = `https://raw.githubusercontent.com/${REPO}/${branch}/${item.path}`;
    const sql = await fetchText(rawUrl);
    fs.writeFileSync(path.join(MIGRATIONS_DIR, fileName), sql, "utf8");
    syncedMigrations.push(fileName);
  }

  const dbTypes = await fetchText(`https://raw.githubusercontent.com/${REPO}/${branch}/src/types/database.ts`);
  fs.writeFileSync(DB_TYPES_PATH, dbTypes.replace(/^\uFEFF/, ""), "utf8");

  const contractDoc = await fetchText(`https://raw.githubusercontent.com/${REPO}/${branch}/docs/BACKEND_CONTRACT.md`).catch(
    () => null,
  );
  if (contractDoc) {
    fs.writeFileSync(path.join(ROOT, "docs", "SHUBHAM_BACKEND_CONTRACT.md"), contractDoc.replace(/^\uFEFF/, ""), "utf8");
  }

  fs.writeFileSync(
    MANIFEST_PATH,
    JSON.stringify(
      {
        upstreamRepo: `https://github.com/${REPO}`,
        branch,
        headSha,
        syncedAt: new Date().toISOString(),
        migrationCount: syncedMigrations.length,
        migrations: syncedMigrations,
      },
      null,
      2,
    ) + "\n",
    "utf8",
  );

  console.log(JSON.stringify({ headSha, migrationCount: syncedMigrations.length, migrations: syncedMigrations }, null, 2));
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
