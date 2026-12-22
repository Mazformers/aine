// Fill these in from your Supabase project (Settings, API Keys): the project URL and the publishable key
// (sb_publishable_...). It is meant to be public: the database's rules decide what it can do.
export const SUPABASE_URL = 'https://ttbjmhozdrvnxlyqopfd.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_Ur_5bJ5LifUUDFJ9HvCShQ_gCPXpbTL';

export const isConfigured = () => !SUPABASE_URL.includes('YOUR-PROJECT') && SUPABASE_ANON_KEY !== 'YOUR-ANON-KEY';
