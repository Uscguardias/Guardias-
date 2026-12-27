// API de Guardias. La base de datos está cerrada: todo pasa por aquí y cada respuesta lleva solo lo que esa persona puede ver.
import { db } from "./db.ts";
// @ts-ignore reglas en JavaScript
import { calendario, construir, disponibles, docsDe, ejecutar, notificacion, recordatorioDePrueba, recordatorios } from "./servicio.js";
import { archivar, drive, juntar, programa, subir, traer, urlScriptOk } from "./documentos.ts";
import { type Clave, claveNueva, deB64u, enviar, servicioOk } from "./push.ts";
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
// ----- notificaciones -----
let CL: Clave | null = null;
const clavePush = async (): Promise<Clave> => { if (CL) return CL; const v = await rpc("app_push_clave", { p_nueva: null }) || await rpc("app_push_clave", { p_nueva: JSON.stringify(await claveNueva()) }); return CL = JSON.parse(v); };
const CATS = ["cambios", "peticiones", "cuadrante", "recordatorio"];
const despues = (p: Promise<unknown>) => { const q = p.catch((e) => console.error("push", e)), E = (globalThis as F).EdgeRuntime; if (E?.waitUntil) E.waitUntil(q); };
// Envía a todos los dispositivos de cada persona y olvida los que ya no existen
async function notificar(l: { id: string; cat?: string; m: F }[]) {
  if (!l.length) return { ok: 0, total: 0 }; const k = await clavePush(), sus: F[] = await rpc("app_push_de", { p_personas: [...new Set(l.map((x) => x.id))] }); let ok = 0; const est: number[] = [];
  await Promise.all(l.flatMap((x) => sus.filter((s) => s.persona_id === x.id && !(x.cat && s.prefs?.[x.cat] === false)).map(async (s) => { const e = await enviar(k, s as any, x.m); est.push(e); if (e >= 200 && e < 300) ok++; else if (e === 404 || e === 410) await rpc("app_push_baja", { p_endpoint: s.endpoint, p_persona: null }); else console.error("push", e, new URL(s.endpoint).hostname); })));
  return { ok, total: est.length, estados: est };
}
const todo = async (yo: F, datos: F) => ({ ...regla(() => construir(datos, yo.id, ahora())), ...(await rpc("app_mio", { p_persona: yo.id })), push: { clave: (await clavePush()).pub, prefs: datos.personas.find((p: F) => p.id === yo.id)?.push || {} }, ...(await listaDocs(yo, datos)), ...(yo.propietario ? { partida: await rpc("app_partida", { p_unidad: yo.unidad_id }) } : {}) });
// Lista corta de los documentos que puede descargar cada uno
const listaDocs = async (yo: F, d: F) => { const dc = await rpc("app_docs", { p_unidad: yo.unidad_id }), l: F[] = regla(() => docsDe(d, yo.id, dc)); return { docs: l.map((x) => ({ id: x.ref, k: x.clase, f: x.f, h: x.h, t: x.t, p: x.p, e: x.e })), ...(yo.propietario ? { drive: { activa: dc.drive, pend: Object.values(dc.refs).filter((v) => v === "p").length } } : {}) }; };
const MAXDOC = 60, soloProp = (yo: F) => { if (!yo.propietario) throw new Aviso("Solo el propietario puede hacer esto.", 403); };
const PUB: Record<string, (P: F, req: Request) => Promise<unknown>> = {
  async nombres(P, req) { return resp(await rpc("app_nombres", { p_codigo: String(P.codigo || ""), p_ip: ip(req) })); },
  async login(P, req) { return resp(await rpc("app_login", { p_codigo: String(P.codigo || ""), p_persona: String(P.id || ""), p_pin: String(P.pin || ""), p_ip: ip(req) })); },
};
// Recordatorios de las 20:00: la llama la base de datos con su propia clave
async function tarea(P: F) {
  const u = await rpc("app_tarea", { p_clave: String(P.clave || "") }); if (!u) throw new Aviso("Sin permiso.", 403);
  if (+new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", hour: "2-digit", hourCycle: "h23" }).format(new Date()) !== 20) return { hora: false };
  let ok = 0; for (const id in u) { despues(archivar(rpc, id)); const d = await rpc("app_datos", { p_unidad: id }), l = []; for (const r of recordatorios(d, u[id], ahora())) if (await rpc("app_recordar", { p_persona: r.id, p_fecha: r.fecha })) l.push({ id: r.id, cat: "recordatorio", m: r.m }); ok += (await notificar(l)).ok; } return { ok };
}
const PRI: Record<string, (P: F, yo: F, token: string) => Promise<unknown>> = {
  async estado(_P, yo) { return await todo(yo, await rpc("app_datos", { p_unidad: yo.unidad_id })); },
  async salir(_P, _yo, token) { await rpc("app_salir", { p_token: token }); return {}; },
  async cambiarPin(P, _yo, token) { return resp(await rpc("app_cambiar_pin", { p_token: token, p_actual: String(P.actual || ""), p_nuevo: String(P.nuevo || "") })); },
  async nota(P, yo) { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(P.fecha))) throw new Aviso("Fecha no válida."); await rpc("app_nota", { p_persona: yo.id, p_fecha: P.fecha, p_texto: String(P.texto || "").trim().slice(0, 80) }); return {}; },
  async pushAlta(P, yo, token) {
    const s = P.sub || {}, k = s.keys || {}, e = String(s.endpoint || ""); let bien = e.length < 1000 && servicioOk(e); try { bien = bien && deB64u(String(k.p256dh)).length === 65 && deB64u(String(k.auth)).length === 16; } catch { bien = false; }
    if (!bien) throw new Aviso("Este navegador no permite notificaciones de esta app."); await rpc("app_push_alta", { p_token: token, p_persona: yo.id, p_endpoint: e, p_p256dh: k.p256dh, p_auth: k.auth }); return {};
  },
  async pushBaja(P, yo) { await rpc("app_push_baja", { p_endpoint: String(P.endpoint || ""), p_persona: yo.id }); return {}; },
  async pushPrefs(P, yo) { const o: F = {}; for (const c of CATS) if (P.prefs?.[c] === false) o[c] = false; await rpc("app_push_prefs", { p_persona: yo.id, p_prefs: o }); return { prefs: o }; },
  // Prueba: a los 10 segundos, para que dé tiempo a bloquear el móvil, o el recordatorio de la próxima guardia al momento
  async pushPrueba(P, yo) {
    if (P.que === "recordatorio") {
      const m = recordatorioDePrueba(await rpc("app_datos", { p_unidad: yo.unidad_id }), yo.id, ahora()) || { ir: "hoy", t: "Mañana tienes guardia de 24 h", c: "Es un ejemplo: ahora no tienes servicios próximos." };
      const r = await notificar([{ id: yo.id, m }]); if (!r.total) throw new Aviso("No tienes ningún dispositivo con las notificaciones activadas."); if (!r.ok) throw new Aviso("El servicio de notificaciones no la ha aceptado (" + r.estados + ")."); return r;
    }
    if (!(await rpc("app_push_de", { p_personas: [yo.id] })).length) throw new Aviso("No tienes ningún dispositivo con las notificaciones activadas.");
    despues(new Promise((z) => setTimeout(z, 10000)).then(() => notificar([{ id: yo.id, m: { ir: "avisosmios", t: "Notificación de prueba", c: "Si lees esto con el móvil bloqueado, funciona." } }])));
    return {};
  },
  // Deshace el periodo de prueba: solo el propietario, con su PIN y una única vez (lo comprueba la base de datos)
  async volverPartida(P, yo, token) { resp(await rpc("app_restaurar", { p_token: token, p_pin: String(P.pin || "") })); return { estado: await todo(yo, await rpc("app_datos", { p_unidad: yo.unidad_id })) }; },
  async aviso(P, yo) { if (!["leer", "borrar"].includes(P.que)) throw new Aviso("Acción no válida."); return { avisos: await rpc("app_aviso", { p_persona: yo.id, p_que: P.que, p_id: String(P.id || ""), p_todos: P.todos === true }) }; },
  async avisosLeidos(_P, yo) { await rpc("app_avisos_leidos", { p_persona: yo.id }); return {}; },
  async enlaceCalendario(P, yo) { return { token: await rpc("app_cal", { p_persona: yo.id, p_nuevo: !!P.nuevo }) }; },
  async disponibles(P, yo) { const d = await rpc("app_datos", { p_unidad: yo.unidad_id }); return regla(() => disponibles(d, yo.id, P.cuadrante, P, ahora())); },
  // Hace una acción sobre una copia y enseña cómo quedaría, sin guardar nada
  async simular(P, yo) {
    const d = await rpc("app_datos", { p_unidad: yo.unidad_id }), r = regla(() => ejecutar(d, yo.id, String(P.cuadrante), String(P.que), P.p || {}, ahora())), e = regla(() => construir(d, yo.id, ahora()));
    return { cuadrantes: e.cuadrantes.filter((c: F) => c.id === P.cuadrante || c.id === r.extra.cuadrante) };
  },
  // Uno o varios documentos; si son varios, juntos en un solo PDF
  async documentos(P, yo) {
    const pedidos = new Set((Array.isArray(P.ids) ? P.ids : []).map(String)), d = await rpc("app_datos", { p_unidad: yo.unidad_id }), dc = await rpc("app_docs", { p_unidad: yo.unidad_id }), l: F[] = regla(() => docsDe(d, yo.id, dc)).filter((x: F) => pedidos.has(x.ref));
    if (!l.length) throw new Aviso("No tienes acceso a ese documento."); if (l.length > MAXDOC) throw new Aviso(`Como mucho ${MAXDOC} documentos de una vez. Elige menos días.`);
    l.reverse(); let t: (string | null)[]; try { t = await traer(rpc, yo.unidad_id, l); } catch (e) { throw new Aviso((e as Error).message); } const ok = t.filter((x): x is string => !!x); if (!ok.length) throw new Aviso("No se ha encontrado en Drive. Puede que se haya borrado.");
    return { nombre: l.length === 1 ? l[0].nombre : `Documentos ${l[0].f} a ${l[l.length - 1].f}.pdf`, base64: l.length === 1 ? ok[0] : await juntar(ok), faltan: l.length - ok.length };
  },
  async pdfCambio(P, yo) { return await PRI.documentos({ ids: [P.id] }, yo, ""); },
  // Conexión con el Drive del propietario
  async drivePreparar(_P, yo) { soloProp(yo); const k = await rpc("app_drive", { p_unidad: yo.unidad_id, p_que: "preparar", p_url: null }); return { codigo: programa(k.clave, "Guardias - Documentos firmados") }; },
  async driveConectar(P, yo) {
    soloProp(yo); const url = String(P.url || "").trim(), k = await rpc("app_drive", { p_unidad: yo.unidad_id, p_que: "leer", p_url: null }); if (!k) throw new Aviso("Primero copia el código."); if (!urlScriptOk(url)) throw new Aviso("Esa dirección no es la de la aplicación web. Empieza por https://script.google.com/macros/s/ y termina en /exec.");
    let r: F; try { r = await drive({ ...k, url }, { que: "probar" }); } catch (e) { throw new Aviso((e as Error).message); } if (r.ok !== true) throw new Aviso("La respuesta de Google no es la esperada. Revisa que has pegado todo el código.");
    await rpc("app_drive", { p_unidad: yo.unidad_id, p_que: "conectar", p_url: url }); despues(archivar(rpc, yo.unidad_id)); return { estado: await todo(yo, await rpc("app_datos", { p_unidad: yo.unidad_id })) };
  },
  async driveSubir(_P, yo) { soloProp(yo); try { await archivar(rpc, yo.unidad_id); while (await subir(rpc, yo.unidad_id)); } catch (e) { throw new Aviso((e as Error).message); } return { estado: await todo(yo, await rpc("app_datos", { p_unidad: yo.unidad_id })) }; },
  async driveQuitar(_P, yo) { soloProp(yo); await rpc("app_drive", { p_unidad: yo.unidad_id, p_que: "quitar", p_url: null }); return { estado: await todo(yo, await rpc("app_datos", { p_unidad: yo.unidad_id })) }; },
  // Cualquier otra acción pasa por las reglas y se guarda de una sola vez; si alguien ha guardado entretanto, se repite con lo último
  async accion(P, yo) {
    for (let i = 0; i < 6; i++) {
      const d = await rpc("app_datos", { p_unidad: yo.unidad_id }), r = regla(() => ejecutar(d, yo.id, String(P.cuadrante), String(P.que), P.p && typeof P.p === "object" ? P.p : {}, ahora()));
      if (r.ops.length) { const g = await rpc("app_aplicar", { p_unidad: yo.unidad_id, p_version: d.version, p_ops: r.ops }); if (g?.conflicto) { await new Promise((z) => setTimeout(z, 60 + Math.random() * 200)); continue; } d.version = g.version; }
      despues(notificar(r.ops.filter((o: F) => o.t === "avisos" && o.push).map((o: F) => { const { cat, ...m } = notificacion(o.v); return { id: o.v.persona_id, cat, m }; })));
      if (r.ops.some((o: F) => ["cambios", "incidencias", "firmas"].includes(o.t))) despues(archivar(rpc, yo.unidad_id));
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
    const P: F = (await req.json().catch(() => null)) || {}; if (P.accion === "tarea") return res(await tarea(P)); if (Object.hasOwn(PUB, P.accion)) return res(await PUB[P.accion](P, req));
    if (!Object.hasOwn(PRI, P.accion)) throw new Aviso("Acción desconocida."); const { yo, token } = await sesion(req); return res(await PRI[P.accion](P, yo, token));
  } catch (e) { if (e instanceof Aviso) return res({ error: e.message }, e.estado); console.error(e); return res({ error: "Ha fallado algo en el servidor. Inténtalo de nuevo." }, 500); }
});
