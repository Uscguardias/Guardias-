// Prepara una base nueva: aplica las migraciones que falten y carga los datos que se le den. Se despliega un momento y se sustituye por la API.
import postgres from "npm:postgres@3.4.5";
const M = ["001_esquema", "002_funciones_completas", "003_turno_americano", "004_notificaciones", "005_copias"], T = ["unidades", "secciones", "personas", "cuadrantes", "cuadrante_miembros", "orden_historico", "sistemas", "permisos", "incidencias", "ediciones", "cambios", "sorteos", "registro", "firmas"];
export function arranque(sha: string, datos: string | null, propietario: { unidad: string } | null) {
  Deno.serve(async () => {
    const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { max: 1, prepare: false }), o: Record<string, unknown> = {};
    try {
      const ref = new URL(Deno.env.get("SUPABASE_URL")!).hostname.split(".")[0], hay = async (q: string) => (await sql.unsafe(`select (${q}) is not null x`))[0].x;
      const ya = [await hay("to_regclass('public.unidades')"), await hay("to_regproc('public.app_aplicar')"), await hay("(select 1 from information_schema.columns where table_schema='public' and table_name='sistemas' and column_name='ciclo')"), await hay("to_regclass('public.suscripciones')"), await hay("to_regclass('public.copias')")];
      for (let i = 0; i < M.length; i++) if (!ya[i]) { const r = await fetch(`https://raw.githubusercontent.com/Uscguardias/Guardias-/${sha}/servidor/migrations/${M[i]}.sql`); if (!r.ok) throw new Error("no está " + M[i]); const t = (await r.text()).replaceAll("oazbpilfiggpjhnioifc", ref); await sql.begin((q) => q.unsafe(t)); (o.migraciones ??= [] as string[] as any); (o.migraciones as string[]).push(M[i]); }
      if (datos) {
        const j: [string, Record<string, unknown>[]][] = JSON.parse(await new Response(new Blob([Uint8Array.from(atob(datos), (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream("gzip"))).text());
        await sql.begin(async (q) => { for (const [t, l] of j) { if (!T.includes(t)) throw new Error("tabla " + t); if (t === "registro" && (await q.unsafe("select 1 from registro limit 1")).length) continue; const c = Object.keys(l[0]).map((k) => `"${k}"`).join(","); o[t] = (await q.unsafe(`insert into public.${t}(${c}) select ${c} from jsonb_populate_recordset(null::public.${t},$1::text::jsonb)${t === "registro" ? "" : " on conflict do nothing"}`, [JSON.stringify(l)])).count; } });
      }
      if (propietario) o.partida = (await sql.unsafe("select public.app_copia($1,'Datos de partida',(select id from public.personas where unidad_id=$1 and propietario),true) n where not exists(select 1 from public.copias where unidad_id=$1 and fija)", [propietario.unidad]))[0]?.n ?? "ya estaba";
      return new Response(JSON.stringify(o));
    } catch (e) { return new Response(JSON.stringify({ ...o, error: String((e as Error).message).slice(0, 300) }), { status: 500 }); } finally { await sql.end(); }
  });
}
