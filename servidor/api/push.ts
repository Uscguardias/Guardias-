// Notificaciones Web Push con las funciones de cifrado del propio navegador/servidor (RFC 8291 y RFC 8292)
const S = crypto.subtle, te = new TextEncoder();
export const b64u = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const deB64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const une = (...l: Uint8Array[]) => { const o = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of l) { o.set(x, i); i += x.length; } return o; };
export type Clave = { pub: string; jwk: JsonWebKey };
export async function claveNueva(): Promise<Clave> { const k = await S.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair; return { pub: b64u(await S.exportKey("raw", k.publicKey)), jwk: await S.exportKey("jwk", k.privateKey) }; }
const hkdf = async (sal: Uint8Array, ikm: Uint8Array, info: Uint8Array, n: number) => new Uint8Array(await S.deriveBits({ name: "HKDF", hash: "SHA-256", salt: sal as BufferSource, info: info as BufferSource }, await S.importKey("raw", ikm as BufferSource, "HKDF", false, ["deriveBits"]), n * 8));
export async function cifrar(p256dh: string, auth: string, texto: string) {
  const ua = deB64u(p256dh), par = await S.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair, as = new Uint8Array(await S.exportKey("raw", par.publicKey));
  const sec = new Uint8Array(await S.deriveBits({ name: "ECDH", public: await S.importKey("raw", ua as BufferSource, { name: "ECDH", namedCurve: "P-256" }, false, []) }, par.privateKey, 256));
  const ikm = await hkdf(deB64u(auth), sec, une(te.encode("WebPush: info\0"), ua, as), 32), sal = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(sal, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16), iv = await hkdf(sal, ikm, te.encode("Content-Encoding: nonce\0"), 12);
  const c = new Uint8Array(await S.encrypt({ name: "AES-GCM", iv: iv as BufferSource }, await S.importKey("raw", cek as BufferSource, "AES-GCM", false, ["encrypt"]), une(te.encode(texto), new Uint8Array([2])) as BufferSource));
  return une(sal, new Uint8Array([0, 0, 16, 0, as.length]), as, c);
}
export async function vapid(k: Clave, endpoint: string) {
  const h = b64u(te.encode(JSON.stringify({ typ: "JWT", alg: "ES256" }))) + "." + b64u(te.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: "https://uscguardias.github.io/Guardias-/" })));
  const f = await S.sign({ name: "ECDSA", hash: "SHA-256" }, await S.importKey("jwk", k.jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]), te.encode(h));
  return `vapid t=${h}.${b64u(f)}, k=${k.pub}`;
}
// Solo se envía a los servicios de notificaciones de los navegadores, nunca a otra dirección
export const servicioOk = (u: string) => { try { const x = new URL(u); return x.protocol === "https:" && !x.port && (x.hostname === "fcm.googleapis.com" || /(^|\.)(push\.apple\.com|notify\.windows\.com|push\.services\.mozilla\.com)$/.test(x.hostname)); } catch { return false; } };
export type Sus = { endpoint: string; p256dh: string; auth: string };
export async function enviar(k: Clave, s: Sus, m: Record<string, unknown>): Promise<number> {
  if (!servicioOk(s.endpoint)) return 410;
  try { const r = await fetch(s.endpoint, { method: "POST", redirect: "manual", signal: AbortSignal.timeout(10000), headers: { Authorization: await vapid(k, s.endpoint), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "43200", Urgency: "high" }, body: await cifrar(s.p256dh, s.auth, JSON.stringify(m)) as BodyInit }); await r.body?.cancel(); return r.status; } catch (e) { console.error("push", (e as Error).message); return 0; }
}
