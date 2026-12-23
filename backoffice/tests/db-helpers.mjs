// Shared by the database tests: a PGlite database with what Supabase provides, and a way to run as a role.
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

export const SUPABASE_STUB = `
create role anon nologin;
create role authenticated nologin;
-- Like current Supabase projects: the secret key's role skips row rules but gets no table rights unless granted.
create role service_role nologin bypassrls;
grant usage on schema public to service_role;
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
create schema auth;
grant usage on schema auth to anon, authenticated;
create function auth.jwt() returns jsonb language sql stable as
  $$ select nullif(current_setting('test.jwt', true), '')::jsonb $$;
grant execute on function auth.jwt() to anon, authenticated;
`;

export async function freshDb(migrations) {
  const db = await PGlite.create();
  await db.exec(SUPABASE_STUB);
  for (const m of migrations) await db.exec(await readFile(`supabase/migrations/${m}`, 'utf8'));
  await db.exec(`insert into members (email, name, initials) values ('you@aine.test', 'You', 'YO');`);
  return db;
}

export async function as(db, role, email, sql, params = []) {
  await db.exec(`set role ${role}; select set_config('test.jwt', '${email ? JSON.stringify({ email }) : ''}', false);`);
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec(`reset role; select set_config('test.jwt', '', false);`);
  }
}
