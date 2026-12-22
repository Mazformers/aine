// Fill these in from your Supabase project (Settings, API). The anon key is meant to be public:
// the database's own rules decide what it can do, which is nothing but submit a brief.
export const SUPABASE_URL = 'https://YOUR-PROJECT.supabase.co';
export const SUPABASE_ANON_KEY = 'YOUR-ANON-KEY';

export const isConfigured = () => !SUPABASE_URL.includes('YOUR-PROJECT') && SUPABASE_ANON_KEY !== 'YOUR-ANON-KEY';
