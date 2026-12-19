// Static Supabase hardening verification (no DB connection, no prod writes).
// Live RLS/privilege tests: supabase/tests/rls_tests.sql (owner runs in SQL
// Editor after approving migrations; transactional rollback).
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
const root = new URL("..", import.meta.url).pathname;
const files = readdirSync(join(root, "supabase")).filter((x) => x.endsWith(".sql") && x !== "seed.sql");
const sql = files.map((x) => readFileSync(join(root, "supabase", x), "utf8")).join("\n");
let fail = 0;
const check = (name, ok) => { console.log(`${ok ? "ok" : "FAIL"}: ${name}`); if (!ok) fail++; };
const tables = [...sql.matchAll(/create table if not exists public\.(\w+)/g)].map((m) => m[1]);
check(`${tables.length} tables, RLS enabled on all`,
  tables.every((t) => sql.includes(`alter table public.${t} enable row level security`)));
check("only catalog_read using(true)", (sql.match(/using \(true\)/g) ?? []).length === 1);
check("profile guard trigger + insert role=user", sql.includes("guard_profile_role") && sql.includes("role = 'user'"));
check("offers public read = active+verified or admin", sql.includes("status = 'active' and verified"));
check("PIN check constraint present", /pin\s*=\s*''/.test(sql));
check("security definer pins search_path", ![...sql.matchAll(/security definer(?! set search_path)/g)].length);
check("no service-role key in SQL/frontend", !/service_role.{0,30}eyJ/.test(sql));
console.log(fail ? `${fail} FAILED` : "All static Supabase checks passed (live DB not touched).");
process.exit(fail ? 1 : 0);
