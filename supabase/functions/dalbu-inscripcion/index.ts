import { createClient } from "npm:@supabase/supabase-js@2.89.0";
import { crearHandler } from "./core.mjs";
const url=Deno.env.get("SUPABASE_URL");
const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const publicKey=Deno.env.get("SUPABASE_ANON_KEY");
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
if(!url||!serviceKey||!publicKey)throw new Error("Falta configuración del servidor de inscripción.");
Deno.serve(crearHandler({
 origin:"https://proteccionvegetal.github.io",
 admin:createClient(url,serviceKey,options),
 publicAuth:()=>createClient(url,publicKey,options)
}));
