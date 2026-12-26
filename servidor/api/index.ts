// API de Guardias. La base de datos está cerrada: todo pasa por aquí y cada respuesta lleva solo lo que esa persona puede ver.
import { db } from "./db.ts";
// @ts-ignore reglas en JavaScript
import { calendario, construir, datosPdf, disponibles, ejecutar } from "./servicio.js";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, authorization", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
class Aviso extends Error { estado: number; constructor(m: string, e = 400) { super(m); this.estado = e; } }
type F = Record<string, any>;
const res = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const rpc = async (f: string, p: F): Promise<any> => { const r = await db.rpc(f, p); if (r.error) throw new Error(f + ": " + r.error.message); return r.data; };
const resp = (r: any) => { if (r?.error) throw new Aviso(r.error, r.estado || 400); return r; };
const ip = (req: Request) => (req.headers.get("x-forwarded-for") || "?").split(",")[0].trim().slice(0, 60);
const ahora = () => ({ hoy: new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(new Date()), ahora: new Date().toISOString() });
const regla = <T>(f: () => T): T => { try { return f(); } catch (e) { if (e instanceof Aviso || (e as Error).constructor !== Error) throw e; throw new Aviso((e as Error).message); } };
async function sesion(req: Request) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer /, ""), yo = token ? await rpc("app_sesion", { p_token: token }) : null;
  if (!yo) throw new Aviso("Tu sesión ha caducado. Entra otra vez con tu PIN.", 401); return { yo, token };
}
const todo = async (yo: F, datos: F) => ({ ...regla(() => construir(datos, yo.id, ahora())), ...(await rpc("app_mio", { p_persona: yo.id })) });
const PUB: Record<string, (P: F, req: Request) => Promise<unknown>> = {
  async nombres(P, req) { return resp(await rpc("app_nombres", { p_codigo: String(P.codigo || ""), p_ip: ip(req) })); },
  async login(P, req) { return resp(await rpc("app_login", { p_codigo: String(P.codigo || ""), p_persona: String(P.id || ""), p_pin: String(P.pin || ""), p_ip: ip(req) })); },
};
const PRI: Record<string, (P: F, yo: F, token: string) => Promise<unknown>> = {
  async estado(_P, yo) { return await todo(yo, await rpc("app_datos", { p_unidad: yo.unidad_id })); },
  async salir(_P, _yo, token) { await rpc("app_salir", { p_token: token }); return {}; },
  async cambiarPin(P, _yo, token) { return resp(await rpc("app_cambiar_pin", { p_token: token, p_actual: String(P.actual || ""), p_nuevo: String(P.nuevo || "") })); },
  async nota(P, yo) { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(P.fecha))) throw new Aviso("Fecha no válida."); await rpc("app_nota", { p_persona: yo.id, p_fecha: P.fecha, p_texto: String(P.texto || "").trim().slice(0, 80) }); return {}; },
  async avisosLeidos(_P, yo) { await rpc("app_avisos_leidos", { p_persona: yo.id }); return {}; },
  async enlaceCalendario(P, yo) { return { token: await rpc("app_cal", { p_persona: yo.id, p_nuevo: !!P.nuevo }) }; },
  async disponibles(P, yo) { const d = await rpc("app_datos", { p_unidad: yo.unidad_id }); return regla(() => disponibles(d, yo.id, P.cuadrante, P, ahora())); },
  // Hace una acción sobre una copia y enseña cómo quedaría, sin guardar nada
  async simular(P, yo) {
    const d = await rpc("app_datos", { p_unidad: yo.unidad_id }), r = regla(() => ejecutar(d, yo.id, String(P.cuadrante), String(P.que), P.p || {}, ahora())), e = regla(() => construir(d, yo.id, ahora()));
    return { cuadrantes: e.cuadrantes.filter((c: F) => c.id === P.cuadrante || c.id === r.extra.cuadrante) };
  },
  async pdfCambio(P, yo) {
    const d = await rpc("app_datos", { p_unidad: yo.unidad_id }), x = regla(() => datosPdf(d, yo.id, String(P.id))), f = await rpc("app_firmas", { p_cambio: x.id });
    const { pdf } = await import("./pdf.ts"); return { nombre: `Cambio ${x.tipo} ${x.iso}.pdf`, base64: await pdf(x, f) };
  },
  // Cualquier otra acción pasa por las reglas y se guarda de una sola vez; si alguien ha guardado entretanto, se repite con lo último
  async accion(P, yo) {
    for (let i = 0; i < 6; i++) {
      const d = await rpc("app_datos", { p_unidad: yo.unidad_id }), r = regla(() => ejecutar(d, yo.id, String(P.cuadrante), String(P.que), P.p && typeof P.p === "object" ? P.p : {}, ahora()));
      if (r.ops.length) { const g = await rpc("app_aplicar", { p_unidad: yo.unidad_id, p_version: d.version, p_ops: r.ops }); if (g?.conflicto) { await new Promise((z) => setTimeout(z, 60 + Math.random() * 200)); continue; } d.version = g.version; }
      return { ...r.extra, estado: await todo(yo, d) };
    }
    throw new Aviso("Hay mucha gente guardando a la vez. Inténtalo de nuevo.", 409);
  },
};
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    if (req.method === "GET") {
      const c = new URL(req.url).searchParams.get("c") || "", p = /^[0-9a-f]{40}$/.test(c) ? await rpc("app_cal_de", { p_token: c }) : null; if (!p) return new Response("Enlace no válido.", { status: 404 });
      return new Response(calendario(await rpc("app_datos", { p_unidad: p.unidad_id }), p.id, ahora()), { headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, max-age=900" } });
    }
    if (req.method !== "POST") return res({ error: "Usa POST." }, 405);
    const P: F = (await req.json().catch(() => null)) || {}; if (Object.hasOwn(PUB, P.accion)) return res(await PUB[P.accion](P, req));
    if (!Object.hasOwn(PRI, P.accion)) throw new Aviso("Acción desconocida."); const { yo, token } = await sesion(req); return res(await PRI[P.accion](P, yo, token));
  } catch (e) { if (e instanceof Aviso) return res({ error: e.message }, e.estado); console.error(e); return res({ error: "Ha fallado algo en el servidor. Inténtalo de nuevo." }, 500); }
});
