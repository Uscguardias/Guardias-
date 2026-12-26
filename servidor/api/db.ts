import { createClient } from "npm:@supabase/supabase-js@2";
const clave = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default;
export const db = createClient(Deno.env.get("SUPABASE_URL")!, clave, { auth: { persistSession: false } });
