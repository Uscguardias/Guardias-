import { PDFDocument, rgb, StandardFonts } from "npm:pdf-lib@1.17.1";
type F = Record<string, any>;
// Documento del cambio con las dos firmas
export async function pdf(x: F, firmas: F[]): Promise<string> {
  const d = await PDFDocument.create(), p = d.addPage([595, 842]), n = await d.embedFont(StandardFonts.Helvetica), b = await d.embedFont(StandardFonts.HelveticaBold), W = 595 - 114;
  const ok = (t: string) => [...String(t)].map((c) => { try { n.encodeText(c); return c; } catch { return "?"; } }).join("");
  const serv = x.tipo === "imaginaria" ? "imaginaria" : x.tipo === "nucleo" ? "núcleo de reacción" : "guardia" + (x.horas === 24 ? " de 24 h" : ""), cu = (s: string) => new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", dateStyle: "short", timeStyle: "short" }).format(new Date(s));
  let y = 760; const linea = (t: string, f = n, s = 12.5, c = rgb(.07, .07, .07)) => { let l = ""; for (const w of ok(t).split(" ")) { if (f.widthOfTextAtSize(l + w, s) > W) { p.drawText(l, { x: 57, y, size: s, font: f, color: c }); y -= s * 1.5; l = ""; } l += w + " "; } p.drawText(l, { x: 57, y, size: s, font: f, color: c }); y -= s * 1.5; };
  linea(("Cambio de servicio de " + serv).toUpperCase(), b, 14); linea(x.firmado ? "Firmado el " + cu(x.firmado) : "", n, 10, rgb(.35, .35, .35)); if (x.anulado) linea("CAMBIO ANULADO", b, 12, rgb(.64, .16, .18)); y -= 22;
  linea(`El ${x.de} desea cambiar el servicio de ${serv} del día ${x.fecha} con el ${x.a}, ${x.vuelta ? `que le corresponde el día ${x.vuelta}.` : "que lo realizará sin devolución."}`); y -= 150;
  for (const [i, rol, nombre, pie] of [[0, "de", x.de, "Solicitante"], [1, "a", x.a, "Acepta el cambio"]] as [number, string, string, string][]) {
    const X = 57 + i * 250, f = firmas.find((z) => z.rol === rol);
    if (f?.firma?.startsWith("data:image/")) { const raw = Uint8Array.from(atob(f.firma.split(",")[1]), (c) => c.charCodeAt(0)), im = f.firma.includes("image/png") ? await d.embedPng(raw) : await d.embedJpg(raw), e = Math.min(210 / im.width, 90 / im.height); p.drawImage(im, { x: X + 8, y: y + 8, width: im.width * e, height: im.height * e }); }
    p.drawLine({ start: { x: X, y }, end: { x: X + 226, y }, thickness: .8 }); let t = ok(nombre), s = 10.5; while (b.widthOfTextAtSize(t, s) > 226) s -= .5; p.drawText(t, { x: X, y: y - 16, size: s, font: b }); p.drawText(ok(pie + (f ? " · " + cu(f.fecha) + (f.firma ? "" : " (en la app, sin firma)") : "")), { x: X, y: y - 30, size: 9, font: n, color: rgb(.35, .35, .35) });
  }
  p.drawText(ok("Documento de la app Guardias · Referencia " + x.id), { x: 57, y: 60, size: 8.5, font: n, color: rgb(.45, .45, .45) }); return await d.saveAsBase64();
}
// Documento de vacaciones o permiso, con quién lo resolvió y cuándo
export async function pdfSolicitud(x: F): Promise<string> {
  const d = await PDFDocument.create(), p = d.addPage([595, 842]), n = await d.embedFont(StandardFonts.Helvetica), b = await d.embedFont(StandardFonts.HelveticaBold), W = 595 - 114, gris = rgb(.35, .35, .35);
  const ok = (t: string) => [...String(t)].map((c) => { try { n.encodeText(c); return c; } catch { return "?"; } }).join(""), cu = (s: string) => new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", dateStyle: "short", timeStyle: "short" }).format(new Date(s));
  let y = 760; const linea = (t: string, f = n, s = 12.5, c = rgb(.07, .07, .07)) => { let l = ""; for (const w of ok(t).split(/\s+/)) { if (l && f.widthOfTextAtSize(l + w, s) > W) { p.drawText(l, { x: 57, y, size: s, font: f, color: c }); y -= s * 1.5; l = ""; } l += w + " "; } p.drawText(l, { x: 57, y, size: s, font: f, color: c }); y -= s * 1.5; };
  const dias = x.habiles != null ? `${x.habiles} ${x.habiles === 1 ? "día hábil" : "días hábiles"}` : `${x.dias} ${x.dias === 1 ? "día" : "días"}`, cuando = x.hasta ? `desde el ${x.desde} hasta el ${x.hasta}, ambos inclusive (${dias}).` : `el ${x.desde}${x.habiles != null ? ` (${dias})` : ""}.`;
  linea(((x.pedida ? "Solicitud de " : "") + x.que).toUpperCase(), b, 14); linea((x.pedida ? "Solicitada" : "Registrada") + " el " + cu(x.creado), n, 10, gris); y -= 22;
  linea(x.pedida ? `El ${x.nombre} solicita ${x.que} ${cuando}` : `Queda registrado: ${x.que} de ${x.nombre}, ${cuando}`); if (x.nota) { y -= 10; linea("Nota: " + x.nota, n, 11, gris); } y -= 26;
  const no = x.estado === "rechazada"; linea(no ? "RECHAZADA" : "AUTORIZADA", b, 13, no ? rgb(.64, .16, .18) : rgb(.12, .36, .29)); if (x.por) linea(`${no ? "Rechazada" : x.pedida ? "Autorizada" : "Registrada"} por ${x.por}${x.en ? " el " + cu(x.en) : ""}.`);
  p.drawText(ok("Documento de la app Guardias · Referencia " + x.id), { x: 57, y: 60, size: 8.5, font: n, color: rgb(.45, .45, .45) }); return await d.saveAsBase64();
}
