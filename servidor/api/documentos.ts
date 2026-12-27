// Documentos en PDF: se guardan fijos al firmarse o resolverse, se copian al Drive del propietario y se descargan de uno en uno o juntos.
import { degrees, PDFDocument, rgb, StandardFonts } from "npm:pdf-lib@1.17.1";
import { pdf, pdfSolicitud } from "./pdf.ts";
// @ts-ignore reglas en JavaScript
import { docsDe } from "./servicio.js";
type F = Record<string, any>; type Rpc = (f: string, p: F) => Promise<any>;
export const urlScriptOk = (u: string) => /^https:\/\/script\.google\.com\/(a\/macros\/[\w.-]+|macros)\/s\/[\w-]{20,200}\/exec$/.test(u);
// Habla con el pequeño programa que el propietario publica en su cuenta de Google
export async function drive(k: F, o: F): Promise<F> {
  let r: Response; try { r = await fetch(k.url, { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ ...o, clave: k.clave }), signal: AbortSignal.timeout(60000) }); } catch { throw new Error("Google Drive no responde. Inténtalo dentro de un rato."); }
  const t = await r.text(); let j: F; try { j = JSON.parse(t); } catch { throw new Error("Google no deja entrar a la app. Revisa que en «Quién tiene acceso» esté puesto «Cualquier usuario» y que diste el permiso."); }
  if (j.error) throw new Error(j.error); return j;
}
const conexion = async (rpc: Rpc, u: string) => { const k = await rpc("app_drive", { p_unidad: u, p_que: "leer", p_url: null }); return k?.activa ? k : null; };
const crear = async (rpc: Rpc, x: F) => x.clase === "cambio" ? await pdf(x.datos, await rpc("app_firmas", { p_cambio: x.ref })) : await pdfSolicitud(x.datos);
// Guarda fijos los que falten y sube a Drive los pendientes. Se puede repetir sin duplicar nada.
export async function archivar(rpc: Rpc, u: string) {
  const [d, dc] = await Promise.all([rpc("app_datos", { p_unidad: u }), rpc("app_docs", { p_unidad: u })]);
  for (const x of docsDe(d, null, dc).filter((x: F) => x.propio && !dc.refs[x.clave] && +new Date(x.cuando) >= +new Date(dc.desde)).slice(0, 20)) await rpc("app_doc_guardar", { p_unidad: u, p_clave: x.clave, p_ref: x.ref, p_clase: x.clase, p_nombre: x.nombre, p_pdf: await crear(rpc, x) });
  return dc.drive ? await subir(rpc, u) : 0;
}
export async function subir(rpc: Rpc, u: string) {
  const k = await conexion(rpc, u); if (!k) return 0; const l: F[] = await rpc("app_doc_pend", { p_unidad: u }); if (!l.length) return 0;
  const r = await drive(k, { que: "guardar", docs: l }); for (const c in r.ids) await rpc("app_doc_subido", { p_unidad: u, p_clave: c, p_id: String(r.ids[c]) }); return Object.keys(r.ids).length;
}
async function sello(b: string) { const d = await PDFDocument.load(b), f = await d.embedFont(StandardFonts.HelveticaBold); for (const p of d.getPages()) p.drawText("CAMBIO ANULADO", { x: 110, y: 330, size: 44, font: f, color: rgb(.72, .16, .18), opacity: .35, rotate: degrees(35) }); return await d.saveAsBase64(); }
// Devuelve cada documento en el mismo orden; los que no estén ni aquí ni en Drive salen vacíos
export async function traer(rpc: Rpc, u: string, l: F[]): Promise<(string | null)[]> {
  const g: F[] = await rpc("app_doc_leer", { p_unidad: u, p_claves: l.map((x) => x.clave) }), por = new Map(g.map((x) => [x.clave, x])), falta = l.filter((x) => { const y = por.get(x.clave); return y && !y.pdf; }), de: Record<string, string> = {};
  if (falta.length) { const k = await conexion(rpc, u); if (!k) throw new Error("Ese documento está en Drive y la app no está conectada. Pídeselo al propietario.");
    const ids = falta.map((x) => por.get(x.clave)!.drive_id); await Promise.all(Array.from({ length: Math.ceil(ids.length / 15) }, async (_, i) => Object.assign(de, (await drive(k, { que: "leer", ids: ids.slice(i * 15, i * 15 + 15) })).docs))); }
  const out: (string | null)[] = []; for (const x of l) { const y = por.get(x.clave); if (y?.pdf) out.push(y.pdf); else if (y) { const b = de[y.drive_id]; out.push(b ? x.sello ? await sello(b) : b : null); } else out.push(await crear(rpc, x)); } return out;
}
export async function juntar(l: string[]) { const d = await PDFDocument.create(); for (const b of l) { const o = await PDFDocument.load(b); for (const p of await d.copyPages(o, o.getPageIndices())) d.addPage(p); } return await d.saveAsBase64(); }
// Lo que el propietario pega en script.google.com. Solo crea y lee PDF, y solo atiende a esta app.
export const programa = (clave: string, carpeta: string) => `// Guardias: guarda los documentos firmados en tu Drive.
// La clave es privada: no compartas este código.
const CLAVE = '${clave}';
const CARPETA = '${carpeta}';

function doPost(e) {
  let r;
  try {
    const o = JSON.parse(e.postData.contents);
    r = o.clave === CLAVE ? hacer(o) : { error: 'La clave no coincide. Copia otra vez el código de la app.' };
  } catch (x) { r = { error: 'Drive: ' + x.message }; }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}
function hacer(o) {
  if (o.que === 'probar') return { ok: true, url: carpeta().getUrl() };
  if (o.que === 'guardar') {
    const cierre = LockService.getScriptLock(); cierre.waitLock(30000);
    try {
      const ids = {};
      o.docs.forEach(function (d) {
        const f = sub(d.clase === 'cambio' ? 'Cambios de guardia' : 'Vacaciones y permisos'), hay = f.getFilesByName(d.nombre);
        while (hay.hasNext()) { const x = hay.next(); if (x.getDescription() === d.clave) { ids[d.clave] = x.getId(); return; } }
        const n = f.createFile(Utilities.newBlob(Utilities.base64Decode(d.pdf), 'application/pdf', d.nombre)); n.setDescription(d.clave); ids[d.clave] = n.getId();
      });
      return { ids: ids };
    } finally { cierre.releaseLock(); }
  }
  if (o.que === 'leer') {
    const docs = {};
    o.ids.forEach(function (id) { try { const b = DriveApp.getFileById(id).getBlob(); if (b.getContentType() === 'application/pdf') docs[id] = Utilities.base64Encode(b.getBytes()); } catch (x) {} });
    return { docs: docs };
  }
  return { error: 'Orden desconocida.' };
}
function carpeta() { const i = DriveApp.getRootFolder().getFoldersByName(CARPETA); return i.hasNext() ? i.next() : DriveApp.createFolder(CARPETA); }
function sub(n) { const c = carpeta(), i = c.getFoldersByName(n); return i.hasNext() ? i.next() : c.createFolder(n); }
// Ejecuta esta función una vez para dar el permiso
function permiso() { carpeta(); }
`;
