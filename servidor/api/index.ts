// API de Guardias. La base de datos está cerrada: todo pasa por aquí y cada respuesta lleva solo lo que esa persona puede ver.
import { db } from "./db.ts";
// @ts-ignore motor en JavaScript, compartido con la app
import { crearMotor } from "./motor.js";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, authorization", "Access-Control-Allow-Methods": "POST, OPTIONS" };
class Aviso extends Error { constructor(m: string, public estado = 400) { super(m); } }
type F = Record<string, any>;
const res = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const ok = <T>(r: { data: T; error: any }): T => { if (r.error) throw new Error(r.error.message); return r.data; };
const hoy = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(new Date());
const D = crearMotor({}).D;
const fecha = (s: any) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s)) || D.s(D.p(s)) !== s) throw new Aviso("Fecha no válida."); return s as string; };
// Lee una tabla entera por páginas
async function todo(t: string, f: (q: any) => any = (q) => q): Promise<F[]> {
  const out: F[] = []; for (let i = 0; ; i += 1000) { const l = ok(await f(db.from(t).select("*")).range(i, i + 999)) as F[]; out.push(...l); if (l.length < 1000) return out; }
}
async function sesion(req: Request): Promise<{ yo: F; token: string }> {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
  const yo = token ? ok(await db.rpc("app_sesion", { p_token: token })) as F | null : null;
  if (!yo) throw new Aviso("Tu sesión ha caducado. Entra otra vez con tu PIN.", 401); return { yo, token };
}
// Monta el estado de cada cuadrante de la unidad, por prioridad, para que nadie tenga servicios que se solapen
async function motores(unidad: string, desde: string, hasta: string) {
  const secciones = await todo("secciones", (q) => q.eq("unidad_id", unidad).order("id"));
  const ids = secciones.map((s) => s.id);
  const cuad = ids.length ? await todo("cuadrantes", (q) => q.in("seccion_id", ids).order("prioridad").order("id")) : [];
  const c = cuad.map((x) => x.id), de = (t: string, o: string) => c.length ? todo(t, (q) => q.in("cuadrante_id", c).order(o)) : Promise.resolve([]);
  const [mi, hi, si, ed, ca, co, bl, inc] = await Promise.all([de("cuadrante_miembros", "orden"), de("orden_historico", "hasta"), de("sistemas", "desde"), de("ediciones", "fecha"), de("cambios", "creado"), de("coberturas", "fecha"), de("bloqueos", "mes"),
    todo("incidencias", (q) => q.eq("unidad_id", unidad).order("desde"))]);
  const incM = inc.map((i) => ({ ...i, miembroId: i.persona_id })), ext: F = {}, M: F = {}, orden: F = {};
  for (const x of cuad) {
    const mio = (l: F[]) => l.filter((r) => r.cuadrante_id === x.id); orden[x.id] = mio(mi).map((r) => r.persona_id);
    const m = crearMotor({ orden: orden[x.id], ordenHist: mio(hi), ancla: { fecha: x.ancla_fecha, miembroId: x.ancla_persona }, navidad: x.navidad || {}, nucleo: x.nucleo, nucleoFijo: x.nucleo_fijo, inc: incM,
      sistemas: mio(si).map((s) => ({ ...s, inicio: s.inicio.slice(0, 5), porTurno: s.por_turno })),
      ed: Object.fromEntries(mio(ed).map((e) => [e.fecha, { miembros: e.miembros.map((z: string) => z || null), motivo: e.motivo, autor: e.autor }])),
      cambios: mio(ca).map((z) => ({ ...z, de: z.de_persona, a: z.a_persona })), coberturas: mio(co), bloqueos: Object.fromEntries(mio(bl).map((b) => [b.mes, b.datos])), externo: structuredClone(ext), horizonte: D.add(hasta, 2) });
    M[x.id] = m; const o = m.ocupacion(x.ancla_fecha, D.add(hasta, 2)); for (const p in o) (ext[p] ??= []).push(...o[p]);
  }
  return { secciones, cuad, M, orden, inc };
}
const ACC: Record<string, (P: F, req: Request) => Promise<unknown>> = {
  async nombres(P, req) { return resp(ok(await db.rpc("app_nombres", { p_codigo: String(P.codigo || ""), p_ip: ip(req) }))); },
  async login(P, req) { return resp(ok(await db.rpc("app_login", { p_codigo: String(P.codigo || ""), p_persona: String(P.id || ""), p_pin: String(P.pin || ""), p_ip: ip(req) }))); },
  async salir(_P, req) { const { token } = await sesion(req); ok(await db.rpc("app_salir", { p_token: token })); return {}; },
  async cambiarPin(P, req) { const { token } = await sesion(req); return resp(ok(await db.rpc("app_cambiar_pin", { p_token: token, p_actual: String(P.actual || ""), p_nuevo: String(P.nuevo || "") }))); },
  async nota(P, req) {
    const { yo } = await sesion(req), f = fecha(P.fecha), t = String(P.texto || "").trim().slice(0, 80);
    if (t) ok(await db.from("notas").upsert({ persona_id: yo.id, fecha: f, texto: t })); else ok(await db.from("notas").delete().eq("persona_id", yo.id).eq("fecha", f)); return {};
  },
  async estado(P, req) {
    const { yo } = await sesion(req), h = hoy(), desde = P.desde ? fecha(P.desde) : D.add(h.slice(0, 8) + "01", -40), hasta = P.hasta ? fecha(P.hasta) : D.add(h, 160);
    if (hasta < desde || D.p(hasta) - D.p(desde) > 420 * 864e5 || hasta > D.add(h, 800)) throw new Aviso("Pide como mucho 14 meses.");
    const { secciones, cuad, M, orden, inc } = await motores(yo.unidad_id, desde, hasta);
    const per = await todo("permisos", (q) => q.eq("persona_id", yo.id).order("cuadrante_id"));
    // nivel: editar, ver (Master autorizado o visor) o integrante
    const nivel = (id: string) => yo.propietario ? "editar" : per.find((p) => p.cuadrante_id === id)?.nivel || (M[id].ordenDe(h).includes(yo.id) || orden[id].includes(yo.id) ? "integrante" : null);
    const vis = cuad.filter((x) => nivel(x.id)), gente = new Set<string>([yo.id]), deQ: F = {};
    const cuadrantes = vis.map((x) => {
      const m = M[x.id], n = nivel(x.id), dias: F = {}; deQ[x.id] = new Set<string>();
      for (let d = desde; d <= hasta; d = D.add(d, 1)) {
        const y = m.dia(d); if (!y) continue; const s = m.sistemaDe(d);
        for (const l of [m.ordenDe(d), y.fin, y.imaginaria, y.nucleo]) l.forEach((p: string) => { if (p) { gente.add(p); deQ[x.id].add(p); } });
        const por = (o: F | null) => o ? (gente.add(o.por), { tipo: o.tipo, por: o.por }) : 0;
        dias[d] = { t: y.tipo, x: y.xmas ? [y.xmas.start, y.xmas.block] : 0, h: s.horas, f: y.franjas.map((f: F) => [f.n, f.de, f.a, f.ids]), i: y.imaginaria, n: y.nucleo, o: y.origen.some(Boolean) ? y.origen.map(por) : 0, e: y.editado ? 1 : 0, b: y.bloqueado ? 1 : 0, ...(n === "editar" ? { s: y.skipped, m: y.edicion?.motivo } : {}) };
      }
      const tr: F[] = []; for (let d = desde; d <= hasta; d = D.add(d, 1)) { const o = m.ordenDe(d); if (tr.at(-1)?.o !== o) tr.push({ desde: d, o }); }
      return { id: x.id, nombre: x.nombre, seccion: x.seccion_id, nivel: n, integrante: orden[x.id].includes(yo.id), ordenes: tr, dias };
    });
    const secV = new Set(vis.map((x) => x.seccion_id)), act = secV.size ? await todo("actividades", (q) => q.in("seccion_id", [...secV]).gte("fecha", desde).lte("fecha", hasta).order("fecha")) : [];
    const ap = act.length ? await todo("actividad_personas", (q) => q.in("actividad_id", act.map((a) => a.id)).order("persona_id")) : []; ap.forEach((a) => gente.add(a.persona_id));
    // En un cuadrante visible se ven las ausencias aprobadas de todos, con su tipo. Las notas y las solicitudes sin resolver, solo el interesado y quien edita
    const edita = (p: string) => p === yo.id || vis.some((x) => nivel(x.id) === "editar" && deQ[x.id].has(p)), veP = (p: string) => p === yo.id || vis.some((x) => deQ[x.id].has(p));
    const incV = inc.filter((i) => i.hasta >= desde && i.desde <= hasta && veP(i.persona_id) && (edita(i.persona_id) || i.estado === "aprobada"))
      .map((i) => ({ id: i.id, p: i.persona_id, tipo: i.tipo, subtipo: i.subtipo, desde: i.desde, hasta: i.hasta, estado: i.estado, ...(edita(i.persona_id) ? { nota: i.nota } : {}) }));
    const nom = Object.fromEntries((await todo("personas", (q) => q.eq("unidad_id", yo.unidad_id).order("id"))).filter((p) => gente.has(p.id)).map((p) => [p.id, p.nombre]));
    const notas = Object.fromEntries((await todo("notas", (q) => q.eq("persona_id", yo.id).gte("fecha", desde).lte("fecha", hasta).order("fecha"))).map((n) => [n.fecha, n.texto]));
    return { hoy: h, desde, hasta, yo: { id: yo.id, nombre: yo.nombre, propietario: yo.propietario }, personas: nom, secciones: secciones.filter((s) => secV.has(s.id)).map((s) => ({ id: s.id, nombre: s.nombre })), cuadrantes, inc: incV,
      actividades: act.map((a) => ({ id: a.id, seccion: a.seccion_id, tipo: a.tipo, fecha: a.fecha, desde: a.desde.slice(0, 5), hasta: a.hasta.slice(0, 5), personas: ap.filter((z) => z.actividad_id === a.id).map((z) => z.persona_id) })), notas };
  },
};
const resp = (r: any) => { if (r?.error) throw new Aviso(r.error, r.estado || 400); return r; };
const ip = (req: Request) => (req.headers.get("x-forwarded-for") || "?").split(",")[0].trim().slice(0, 60);
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return res({ error: "Usa POST." }, 405);
  try { const P = await req.json().catch(() => ({})), f = Object.hasOwn(ACC, P?.accion) ? ACC[P.accion] : null; if (!f) throw new Aviso("Acción desconocida."); return res(await f(P, req)); }
  catch (e) { if (e instanceof Aviso) return res({ error: e.message }, e.estado); console.error(e); return res({ error: "Ha fallado algo en el servidor. Inténtalo de nuevo." }, 500); }
});
