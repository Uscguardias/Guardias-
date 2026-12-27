// Reglas de la app, llevadas desde la versión de Apps Script. Trabajan sobre una copia en memoria de un cuadrante (H)
// y son síncronas; index.ts guarda después los cambios de una sola vez.
import {crearMotor,motorCon,problemasImagNuevos,problemaImagCambio,problemasNucleoNuevos,errorCambioNucleo,errorCambioImag,etiquetaInc,errorVacaciones,PERMISOS} from "./motor.js";
let H=null, fila=1;
const COLS={Personas:['Id','Nombre','PIN','Orden','Master','Email','Visto','Permisos','Telefono','Visible'],Config:['Clave','Valor'],Incidencias:['Id','IntegranteId','Tipo','Desde','Hasta','Nota','Creado','Autor','Estado','ResueltoPor','ResueltoEn','Subtipo'],Ediciones:['Fecha','Miembros','Autor','EditadoEn','Motivo'],
  Cambios:['Id','Fecha','De','A','Vuelta','Creado','Autor','Anulado','AnuladoEn','AnuladoPor','Estado','FirmadoEn','PdfId','Espera','Enlace','Tipo','Grupo'],Firmas:['CambioId','Rol','Firma','Fecha'],Registro:['Fecha','AutorId','Tipo','Texto','Dia','Ref'],Bloqueos:['Mes','Datos','Autor','Fecha'],Coberturas:['Id','Fecha','Ausente','Cubre','Motivo','Autor','Creado'],OrdenHist:['Hasta','Orden','Autor','Fecha'],Sorteos:['Fecha','Orden','Autor','Creado']};
const leer=n=>(H.hojas[n]||(H.hojas[n]=[])).map(o=>Object.assign({},o));
function escribir(n,row,v){ const o=H.hojas[n].find(x=>x._row===row); COLS[n].forEach((k,i)=>{ o[k]=v[i]==null?'':String(v[i]); }); }
function anadir(n,v){ const o={_row:'n'+(fila++)}; COLS[n].forEach((k,i)=>{ o[k]=v[i]==null?'':String(v[i]); }); (H.hojas[n]||(H.hojas[n]=[])).push(o); }
const guardarObj=(n,o)=>escribir(n,o._row,COLS[n].map(k=>o[k]));
function borrarFila(n,row){ H.hojas[n]=H.hojas[n].filter(x=>x._row!==row); }
const firmasDe=id=>leer('Firmas').filter(f=>f.CambioId===id);
function cfg(){ const o={}; leer('Config').forEach(r=>{ o[r.Clave]=r.Valor; }); return o; }
function setCfg(k,v){ const r=H.hojas.Config.find(x=>x.Clave===k); if(r) r.Valor=String(v); else anadir('Config',[k,v]); }
const ahora=()=>H.ahora, hoy=()=>H.hoy, bump=()=>{}, encolar=(tipo,d)=>H.cola.push(Object.assign({tipo},d)), avisar=(id,asunto,texto)=>encolar('aviso',{id,asunto,texto});
const azar=n=>{ const m=Math.floor(4294967296/n)*n, a=new Uint32Array(1); do crypto.getRandomValues(a); while(a[0]>=m); return a[0]%n; };
const pinAleatorio=()=>{ let p; do p=String(azar(1000000)).padStart(6,'0'); while(/^(\d)\1{5}$/.test(p)||'01234567890'.includes(p)||'09876543210'.includes(p)); return p; };
export const nuevoId=p=>p+Date.now().toString(36)+azar(2176782336).toString(36).padStart(6,'0');
// ¿Quedan pegados dos servicios de esta persona? En 24 h, dos días seguidos; en turnos más cortos, si no hay descanso mínimo
function pegadas(m,id,x,d){ const a=(m.ocupacion(x,x)[id]||[])[0], b=(m.ocupacion(d,d)[id]||[])[0]; if(!a||!b) return false; const desc=Math.max(1,m.sistemaDe(d).descanso); return a.ini<b.fin+desc&&b.ini<a.fin+desc; }
// Nadie puede coger un puesto que choque con un servicio suyo en otro cuadrante. No se dice cuál.
function sinChoque(C,ps,id,d,i){ const l=(H.otros||{})[id]; if(!l) return; const m=motorServidor(C,ps), t=m.tramoH(d,i), desc=m.sistemaDe(d).descanso; if(l.some(e=>t.ini<e.fin+desc&&e.ini<t.fin+desc)) throw new Error(nom(ps,id)+' no está disponible el '+fmtCorto(d)+'.'); }
// Funciones que se pueden encender o apagar en cada cuadrante
export const FUNCIONES={cambios:{n:'Cambios de guardia entre compañeros',g:'Cambios'},cambiosImag:{n:'Cambios de imaginaria',g:'Cambios'},cambiosNuc:{n:'Cambios de núcleo de reacción',g:'Cambios'},firma:{n:'Firma obligatoria en los cambios',g:'Cambios'},marcas:{n:'Marcas y notas de los cambios en el cuadrante',g:'Cambios'},
  imaginaria:{n:'Imaginaria',g:'Servicios'},navidad:{n:'Corte de Navidad',g:'Servicios'},nucleo:{n:'Núcleo de reacción',g:'Servicios'},sorteo:{n:'Sorteo de turnos',g:'Servicios'},coberturas:{n:'Coberturas de ausencias',g:'Servicios'},edicion:{n:'Edición de días a mano',g:'Servicios'},bloqueos:{n:'Bloqueo de meses',g:'Servicios'},
  solicitudes:{n:'Solicitudes de vacaciones y permisos',g:'Personas'},presentes:{n:'Presente / tiro',g:'Personas'},actividades:{n:'Actividades de la sección',g:'Personas'},contactos:{n:'Teléfono y correo visibles para los compañeros',g:'Personas'},notas:{n:'Notas personales en el calendario',g:'Personas'},calendario:{n:'Conexión con el calendario del móvil',g:'Personas'},
  avisos:{n:'Avisos dentro de la app',g:'Herramientas'},push:{n:'Notificaciones en el móvil',g:'Herramientas'},registro:{n:'Registro de movimientos',g:'Herramientas'},ordenes:{n:'Chat de órdenes',g:'Herramientas'},exportar:{n:'Exportar a Excel',g:'Herramientas'},documentos:{n:'Documentos en PDF de cambios, vacaciones y permisos',g:'Herramientas'}};
const sistemas=()=>JSON.parse(cfg().Sistemas||'[]');
const sisHoy=()=>{ const l=sistemas(); return l.filter(s=>s.desde<=H.hoy).pop()||l[0]||{}; };
export function activa(k){ const C=cfg(); if(k==='imaginaria'||k==='navidad') return sisHoy()[k]!==false; if(k==='nucleo') return !!nucleo(C); return JSON.parse(C.Funciones||'{}')[k]!==false; }
function funcionDe(a,P){ if(a==='addCambio') return P.tipo==='imaginaria'?'cambiosImag':P.tipo==='nucleo'?'cambiosNuc':'cambios'; if(a==='addInc'&&P.tipo==='presente') return 'presentes';
  return {solicitarInc:'solicitudes',sortear:'sorteo',addPresentes:'presentes',cubrirAusencia:'coberturas',setEd:'edicion',bloquearMes:'bloqueos',addActividad:'actividades'}[a]; }
// Añade un tramo del sistema de turnos desde una fecha; lo anterior no cambia
export function ponerSistema(x,desde){ const l=sistemas(), base=l.filter(s=>s.desde<=desde).pop()||l[0], n=Object.assign({},base,x,{desde}); const r=l.filter(s=>s.desde!==desde).concat([n]).sort((a,b)=>a.desde<b.desde?-1:1); setCfg('Sistemas',JSON.stringify(r)); if(H.motor) H.motor.sistemas=r; }
export function ponerFuncion(k,v){ if(!FUNCIONES[k]) throw new Error('Función no válida.');
  if(v&&(k==='imaginaria'||k==='navidad')&&sisHoy().ciclo) throw new Error('Con el turno americano no se usa «'+FUNCIONES[k].n+'».');
  if(k==='imaginaria'||k==='navidad'){ if(activa(k)!==v) ponerSistema({[k]:v},H.hoy); return; }
  if(k==='nucleo'){ const n=JSON.parse(cfg().Nucleo||'null'); if(!n){ if(v) throw new Error('Para activar el núcleo, pon antes sus fechas en «Núcleo de reacción».'); return; } n.activo=v; setCfg('Nucleo',JSON.stringify(n)); asegurarNucleoFijo(); return; }
  const f=JSON.parse(cfg().Funciones||'{}'); f[k]=v; setCfg('Funciones',JSON.stringify(f)); }
function mantener(){ const ps=personas(), C=cfg(); revisarEspera(C,ps); revisarAfectados(C,ps); eximirAusentes(C,ps); }
function leerSorteos(){ const o={}; leer('Sorteos').forEach(function(r){ try{ o[r.Fecha]={orden:JSON.parse(r.Orden),autor:r.Autor,creado:r.Creado}; }catch(_){} }); return o; }
// Sorteos que puede ver esta persona: los de sus guardias (y todos el propietario)
function sorteosPara(p,C,ps){
  const all=leerSorteos(), ks=Object.keys(all); if(!ks.length) return {};
  if(p.id===C.Propietario) return all;
  const out={}; ks.forEach(function(k){ if(all[k].orden.indexOf(p.id)>=0) out[k]=all[k]; }); return out;
}
function leerOrdenHist(){ return leer('OrdenHist').map(function(r){ let o=[]; try{ o=JSON.parse(r.Orden); }catch(_){} return {hasta:r.Hasta,orden:o,autor:r.Autor,fecha:r.Fecha,_row:r._row}; }).filter(function(t){return t.hasta&&t.orden.length;}).sort(function(a,b){return a.hasta<b.hasta?-1:1;}); }
function leerCob(){ return leer('Coberturas').map(function(r){ return {id:r.Id,fecha:r.Fecha,ausente:r.Ausente,cubre:r.Cubre,motivo:r.Motivo,autor:r.Autor,creado:r.Creado,_row:r._row}; }); }
// Opciones que el propietario puede activar o desactivar a cada Master
const OPCIONES_MASTER={
  cambios:'Hacer, anular y cancelar cambios de guardia',
  editar:'Editar días a mano',
  coberturas:'Cubrir ausencias con la imaginaria',
  bloquear:'Bloquear y desbloquear meses',
  aprobar:'Aprobar o rechazar vacaciones y permisos',
  incidencias:'Poner vacaciones, bajas, permisos, presente y tiro',
  actividades:'Convocar y quitar actividades de la sección',
  integrantes:'Añadir, ordenar y quitar integrantes, sus contactos y su PIN',
  turnos:'Cambiar la duración y la forma de los turnos',
  ajustes:'Inicio del cuadrante, Navidad y festivos',
  nucleo:'Activar y cambiar las fechas del núcleo de reacción',
  exportar:'Exportar a hoja de cálculo',
  registro:'Ver el registro',
  ordenes:'Usar el chat de órdenes'
};
const TIPOS={vacaciones:'Vacaciones',baja:'Baja',permiso:'Permiso',presente:'Presente / tiro'};
const SOLICITABLES={vacaciones:1,permiso:1};
// Valida el tipo y el tipo de permiso; un 'curso' antiguo pasa a ser permiso de curso
function tipoSub(P){ let t=P.tipo, sub=String(P.subtipo||''); if(t==='curso'){ t='permiso'; sub='curso'; } if(t!=='permiso') sub=''; if(sub&&!PERMISOS[sub]) throw new Error('Tipo de permiso no válido.'); return {tipo:t,subtipo:sub}; }
function descInc(i){ return etiquetaInc(i).n.toLowerCase(); }
function personas(){ return leer('Personas').map(function(r){ const o=parseInt(r.Orden,10); return {id:r.Id,nombre:r.Nombre,pin:r.PIN,orden:isNaN(o)?null:o,master:/^s[ií]$/i.test(r.Master),visor:/^visor$/i.test(r.Master),email:r.Email,telefono:r.Telefono||'',visible:r.Visible!=='NO',visto:r.Visto,quitados:String(r.Permisos||'').split(',').map(function(x){return x.trim();}).filter(function(x){return OPCIONES_MASTER[x];}),_row:r._row}; }); }
function filaPersona(p){ return [p.id,p.nombre,p.pin,p.orden==null?'':p.orden,p.visor?'VISOR':p.master?'SI':'NO',p.email||'',p.visto||'',(p.quitados||[]).join(','),p.telefono||'',p.visible===false?'NO':'SI']; }
// Opciones activas de un Master (el propietario las tiene todas)
function opcionesDe(p,C){ return Object.keys(OPCIONES_MASTER).filter(function(k){ return p.id===C.Propietario||(p.quitados||[]).indexOf(k)<0; }); }
function festivos(C){ try{ const l=JSON.parse(C.Festivos||'[]'); return Array.isArray(l)?l:[]; }catch(_){ return []; } }
function leerBloqueos(){ const o={}; leer('Bloqueos').forEach(function(r){ try{ o[r.Mes]=JSON.parse(r.Datos); o[r.Mes].autor=r.Autor; o[r.Mes].fecha=r.Fecha; o[r.Mes]._row=r._row; }catch(_){} }); return o; }
function enCuadrante(ps){ return ps.filter(function(p){return p.orden!=null;}).sort(function(a,b){return a.orden-b.orden;}); }
function nom(ps,id){ const p=ps.find(function(x){return x.id===id;}); return p?p.nombre:'(eliminado)'; }
function leerInc(){ return leer('Incidencias').map(function(r){ const vieja=r.Tipo==='curso'; return {id:r.Id,miembroId:r.IntegranteId,tipo:vieja?'permiso':r.Tipo,subtipo:vieja?'curso':(r.Subtipo||''),desde:r.Desde,hasta:r.Hasta||r.Desde,nota:r.Nota,creado:r.Creado,autor:r.Autor,estado:r.Estado||'aprobada',resueltoPor:r.ResueltoPor,resueltoEn:r.ResueltoEn,_row:r._row,_raw:r}; }); }
function leerEd(){ const ed={}; leer('Ediciones').forEach(function(r){ ed[r.Fecha]={miembros:JSON.parse(r.Miembros||'[]').map(function(x){return x||null;}),autor:r.Autor,editadoEn:r.EditadoEn,motivo:r.Motivo||'',_row:r._row}; }); return ed; }
function leerCam(){ return leer('Cambios').map(function(r){ return {id:r.Id,tipo:r.Tipo==='imaginaria'?'imaginaria':r.Tipo==='nucleo'?'nucleo':'guardia',fecha:r.Fecha,de:r.De,a:r.A,vuelta:r.Vuelta||null,creado:r.Creado,autor:r.Autor,anulado:r.Anulado==='SI',anuladoEn:r.AnuladoEn,anuladoPor:r.AnuladoPor,estado:r.Estado||'firmado',firmadoEn:r.FirmadoEn,pdfId:r.PdfId,espera:(function(){ try{ return r.Espera?JSON.parse(r.Espera):null; }catch(_){ return null; } })(),enlace:r.Enlace||'',grupo:r.Grupo||'',_row:r._row,_raw:r}; }); }
// El núcleo se fija al activarlo: después solo cambia con cambios de núcleo firmados (no se recalcula con cada cambio)
function nucleoFijo(C){ try{ const o=JSON.parse(C.NucleoFijo||'null'); return o&&o.dias?o:null; }catch(_){ return null; } }
export function asegurarNucleoFijo(){
  const C=cfg(), n=nucleo(C), f=nucleoFijo(C);
  if(!n){ return; }
  if(f&&f.desde===n.desde&&f.hasta===n.hasta) return;
  const ps=personas(), m=crearMotor(estadoMotor(C,ps,{nucleoFijo:null}));
  setCfg('NucleoFijo',JSON.stringify({desde:n.desde,hasta:n.hasta,dias:m.nucleoCalculado()}));
}
function nucleo(C){ try{ const o=C.Nucleo===undefined||C.Nucleo===''?{desde:'2026-12-18',hasta:'2027-01-10',n:4}:JSON.parse(C.Nucleo); return o&&o.desde&&o.hasta&&o.activo!==false?{desde:o.desde,hasta:o.hasta,n:+o.n||4}:null; }catch(_){ return null; } }
function navidad(C){ try{ const o=JSON.parse(C.Navidad||'{}'); return o&&typeof o==='object'?o:{}; }catch(_){ return {}; } }
function estadoMotor(C,ps,extra){
  return Object.assign({orden:enCuadrante(ps).map(function(p){return p.id;}),ordenHist:leerOrdenHist().map(function(t){return {hasta:t.hasta,orden:t.orden};}),ancla:{fecha:C.AnclaFecha,miembroId:C.AnclaId},navidad:navidad(C),nucleo:nucleo(C),nucleoFijo:nucleo(C)?nucleoFijo(C):null,inc:leerInc(),ed:leerEd(),cambios:leerCam(),bloqueos:bloqueosMotor(),coberturas:leerCob(),horizonte:crearMotor({}).D.add(hoy(),200)},H.motor||{},extra||{});
}
function motorServidor(C,ps){ return crearMotor(estadoMotor(C,ps)); }
// Reglas de imaginaria para un cambio de guardia nuevo: si deja a alguien de imaginaria saliente o de permiso, no se puede hacer
function sinProblemaImag(C,ps,sw){ const t=problemaImagCambio(estadoMotor(C,ps),{id:sw.id,tipo:'guardia',fecha:sw.fecha,de:sw.de,a:sw.a,vuelta:sw.vuelta||null},hoy(),function(id){return nom(ps,id);}); if(t) throw new Error(t); }
function sinProblemaNucleo(C,ps,sw){ const l=problemasNucleoNuevos(estadoMotor(C,ps),[{id:sw.id,tipo:'guardia',fecha:sw.fecha,de:sw.de,a:sw.a,vuelta:sw.vuelta||null}],hoy());
  if(l.length) throw new Error(l.map(function(p){return nom(ps,p.id)+' está de núcleo de reacción el '+fmtCorto(p.dia)+' y '+p.motivo;}).join('; ')+'. Antes hay que cambiar ese núcleo de reacción con otro compañero.'); }
function esImag(c){ return c&&c.tipo==='imaginaria'; }
function esNuc(c){ return c&&c.tipo==='nucleo'; }
function esParte(c){ return c&&c.tipo!=='guardia'; }
function nomServ(c){ return esNuc(c)?'núcleo de reacción':esImag(c)?'imaginaria':'guardia'; }
// Cambia las palabras de los textos de guardia a imaginaria
function txtTipo(s,c){ if(!esParte(c)) return s; const n=nomServ(c), N=n.charAt(0).toUpperCase()+n.slice(1); return String(s).replace(/servicio de guardia/g,'servicio de '+n).replace(/guardia/g,n).replace(/guardias/g,esNuc(c)?'núcleos de reacción':'imaginarias').replace(/guardia/g,n).replace(/Guardia/g,N); }
function bloqueosMotor(){ const b=leerBloqueos(), o={}; Object.keys(b).forEach(function(k){ o[k]={dias:b[k].dias,sig:b[k].sig,grupos:b[k].grupos}; }); return o; }
// Simula el cuadrante con un cambio nuevo y comprueba que nadie queda con dos guardias seguidas
// Simula el cuadrante con el cambio. Si alguien quedaría con dos guardias seguidas devuelve
// {id: persona, dia: guardia que tendrá que cambiar antes, nueva: guardia que recibe}; si no, null.
function solape(C,ps,sw){
  if(esImag(sw)) return null;
  const otros=leerCam().filter(function(c){return c.id!==sw.id;});
  const m=crearMotor(estadoMotor(C,ps,{cambios:otros.concat([{id:sw.id||'nuevo',fecha:sw.fecha,de:sw.de,a:sw.a,vuelta:sw.vuelta||null,creado:'~',estado:'firmado'}])}));
  const lista=[];
  const comprobar=function(id,d){ const f=m.finalOf(d); if(!f||f.fin.indexOf(id)<0) return; [m.D.add(d,-1),m.D.add(d,1)].forEach(function(x){ const g=m.finalOf(x); if(g&&g.fin.indexOf(id)>=0&&pegadas(m,id,x,d)) lista.push({id:id,dia:x,nueva:d}); }); };
  comprobar(sw.a,sw.fecha); if(sw.vuelta) comprobar(sw.de,sw.vuelta);
  return lista.length?lista:null;
}
function textoSolape(ps,l){ if(!l) return ''; if(!Array.isArray(l)) l=[l]; return l.map(function(x){ return nom(ps,x.id)+' quedaría con guardia el '+fmtCorto(x.dia<x.nueva?x.dia:x.nueva)+' y el '+fmtCorto(x.dia<x.nueva?x.nueva:x.dia)+': antes tiene que cambiar su guardia del '+fmtCorto(x.dia); }).join('; '); }
function sinSeguidas(C,ps,sw){ const x=solape(C,ps,sw); if(x) throw new Error(textoSolape(ps,x).replace(': antes tiene','. No se pueden hacer dos guardias seguidas; antes tiene')+'.'); }
// Revisa los cambios en espera: si el solape ya se ha resuelto (se cambió esa guardia), se aplican y se enlazan como cambio triple
// Si el cuadrante se reordena (imaginaria, cambios en la lista, bajas…), los cambios que ya no encajan se anulan solos y se avisa
function revisarAfectados(C,ps){
  const m=motorServidor(C,ps), h=hoy(); let hecho=false;
  const aplicado=function(sw,d){ if(esNuc(sw)){ const n=m.nucleoOf(d); return !!(n&&n.aplicados.indexOf(sw.id)>=0); } if(esImag(sw)) return m.imagOf(d).aplicados.indexOf(sw.id)>=0; const f=m.finalOf(d); return !!(f&&f.aplicados.indexOf(sw.id)>=0); };
  const lista=function(sw,d){ if(esNuc(sw)){ const n=m.nucleoOf(d); return n?n.lista:null; } if(esImag(sw)) return m.imagOf(d).lista; const f=m.finalOf(d); return f?f.fin:null; };
  const vistos={};
  leerCam().forEach(function(c){
    if(c.anulado||c.fecha<h||vistos[c.id]) return;
    // con vacaciones, permiso o baja aprobados no se hace la guardia de otro: el cambio se anula o la petición se cancela
    const sinDia=ausenteEnCambio(m,c); if(sinDia){ const mot=nom(ps,sinDia.id)+' está de '+sinDia.t+' el '+fmtCorto(sinDia.d), ls=partesDe(c);
      if(c.estado==='firmado'||c.estado==='espera'){ if(esParte(c)) return; c._raw.Anulado='SI'; c._raw.AnuladoEn=ahora(); c._raw.AnuladoPor='auto'; guardarObj('Cambios',c._raw); const l=anularPartes(c,'auto'); l.concat(c).forEach(function(x){ vistos[x.id]=1; }); avisarAnulado(c,l,ps,'',mot+': se ha anulado'); }
      else if(c.estado==='pendiente'||c.estado==='aceptado'){ ls.forEach(function(x){ vistos[x.id]=1; }); c._raw.Estado='cancelado'; c._raw.FirmadoEn=ahora(); guardarObj('Cambios',c._raw); if(c.grupo) cancelarGrupo(c.grupo,c.id); avisarPartes(ls,ps,'',function(id,x){ return ['Cancelado: '+nomServ(x)+' del '+fmtCorto(x.fecha),mot+', así que se cancela la petición de '+peticion(ps,x,id)+'.']; }); }
      else return;
      registro('','Cambio anulado (ausencia)',mot+': se anula el cambio de '+nomServ(c)+' de '+nom(ps,c.de)+' y '+nom(ps,c.a)+' del '+fmtCorto(c.fecha)+'.',c.fecha,c.id); hecho=true; return; }
    if(c.grupo&&esParte(c)&&c.estado!=='firmado') return;
    let mal=false;
    if(c.estado==='firmado') mal=!aplicado(c,c.fecha)||(c.vuelta&&c.vuelta>=h&&!aplicado(c,c.vuelta));
    else if(c.estado==='pendiente'){ const f=lista(c,c.fecha); mal=!f||f.indexOf(c.de)<0||f.indexOf(c.a)>=0; if(!mal&&c.vuelta){ const g=lista(c,c.vuelta); mal=!g||g.indexOf(c.a)<0||g.indexOf(c.de)>=0; } }
    else return;
    if(!mal) return;
    const txt=(esParte(c)?'el cambio de '+nomServ(c)+' entre ':'el cambio entre ')+nom(ps,c.de)+' y '+nom(ps,c.a)+' del '+fmtCorto(c.fecha)+(c.vuelta?' (devolución el '+fmtCorto(c.vuelta)+')':'');
    if(c.estado==='firmado'){ c._raw.Anulado='SI'; c._raw.AnuladoEn=ahora(); c._raw.AnuladoPor='auto'; }
    else { c._raw.Estado='cancelado'; c._raw.FirmadoEn=ahora(); }
    guardarObj('Cambios',c._raw); if(c.grupo&&c.estado==='pendiente') cancelarGrupo(c.grupo,c.id);
    registro('','Cambio anulado (cuadrante reordenado)','Se anula '+txt+': con el cuadrante reordenado ya no encaja.',c.fecha,c.id);
    if(c.estado==='firmado'){ const l=anularPartes(c,'auto'); l.forEach(function(x){ vistos[x.id]=1; }); avisarAnulado(c,l,ps,'','El cuadrante se ha reordenado y ya no encaja: se ha anulado'); }
    else avisarPartes(c.grupo?partesDe(c):[c],ps,'',function(id,x){ return ['Cancelado: '+nomServ(x)+' del '+fmtCorto(x.fecha),'El cuadrante se ha reordenado y se cancela la petición de '+peticion(ps,x,id)+', porque ya no encaja. Si hace falta, se puede pedir de nuevo.']; });
    hecho=true;
  });
  if(hecho) bump();
}
// Quién no puede hacer lo que recibe en un cambio porque ese día está ausente: {id,d,t} o null
function ausenteEnCambio(m,c){ const h=hoy(); for(const x of [[c.a,c.fecha],[c.de,c.vuelta]]) if(x[1]&&x[1]>=h){ const t=m.ausente(x[0],x[1]); if(t) return {id:x[0],d:x[1],t:t}; } return null; }
function vacHabiles(C,tipo,de,ha){ if(tipo!=='vacaciones') return; const e=errorVacaciones(de,ha,festivos(C)); if(e) throw new Error(e); }
function sinAusencia(C,ps,l){ const m=motorServidor(C,ps); l.forEach(function(x){ if(!x[1]) return; const t=m.ausente(x[0],x[1]); if(t) throw new Error(nom(ps,x[0])+' está de '+t+' el '+fmtCorto(x[1])+' y no puede hacer servicios.'); }); }
// Quien está ausente queda exento de todo. El núcleo y la imaginaria pasan solos a otro compañero; si la guardia sigue a su nombre, se avisa a los Masters
function eximirAusentes(C,ps){
  const h=hoy(), libra={}, toca={}, apunta=function(o,id,t){ (o[id]=o[id]||[]).push(t); };
  let m=motorServidor(C,ps); const D=m.D, tope=D.add(h,200), en=enCuadrante(ps).map(function(p){return p.id;});
  // Si ya no hace falta el relevo (se quitó la ausencia), vuelve a quien le tocaba
  leerCam().forEach(function(c){ if(c.autor!=='auto'||c.anulado||c.estado!=='firmado'||!esParte(c)||c.grupo||c.fecha<h) return; const o=esNuc(c)?m.nucleoOf(c.fecha):m.imagOf(c.fecha); if(!o||o.aplicados.indexOf(c.id)<0||o.lista.indexOf(c.a)<0) return;
    if(esNuc(c)?m.motivoNoNucleo(c.de,c.fecha):m.motivoNoImag(c.de,c.fecha)) return;
    c._raw.Anulado='SI'; c._raw.AnuladoEn=ahora(); c._raw.AnuladoPor='auto'; guardarObj('Cambios',c._raw); registro('','Relevo por ausencia',nom(ps,c.de)+' vuelve a tener '+elServ(c)+' del '+fmtCorto(c.fecha)+': ya no está ausente.',c.fecha,c.id); avisarAnulado(c,[],ps,'','Ya no hace falta el relevo: se ha anulado'); });
  m=motorServidor(C,ps);
  const cuenta={}; const N=nucleo(C); if(N) for(let d=N.desde;d<=N.hasta;d=D.add(d,1)){ const n=m.nucleoOf(d); if(n) n.lista.forEach(function(id){ cuenta[id]=(cuenta[id]||0)+1; }); }
  const porCubrir=function(id,d,s,mot){ if(leer('Registro').some(function(r){return r.Tipo==='Por cubrir'&&r.Dia===d&&r.Ref===s+id;})) return; const t=nom(ps,id)+' tiene '+s+' el '+fmtLargo(d)+' y '+mot+'. Hay que poner a otra persona.';
    registro('','Por cubrir',t,d,s+id); ps.filter(function(p){return puedeMaster(p,C)&&opcionesDe(p,C).indexOf('cambios')>=0;}).forEach(function(p){ avisar(p.id,'Por cubrir: '+s.replace(/^(la|el) /,'')+' del '+fmtCorto(d),t); }); };
  const relevo=function(tipo,d,id,mot){
    const nu=tipo==='nucleo', s=nu?'el núcleo de reacción':'la imaginaria', ord=m.ordenDe(d).filter(function(x){return en.indexOf(x)>=0;}), i0=ord.indexOf(id), rot=ord.map(function(_,k){return ord[(i0+1+k)%ord.length];});
    const lista=nu?m.nucleoOf(d).lista:m.imagOf(d).lista, nl=nu?[]:(m.nucleoOf(d)||{lista:[]}).lista;
    let l=rot.filter(function(x){ return lista.indexOf(x)<0&&nl.indexOf(x)<0&&!(nu?m.motivoNoNucleo(x,d):m.motivoNoImag(x,d)); });
    if(nu){ const x=m.xmasInfo(d), g=x&&m.sched(d).groups[x.Y], v=g?(x.block===1?g.B:g.A):null, l2=v?l.filter(function(y){return v.indexOf(y)>=0;}):l; if(l2.length) l=l2; l=l.map(function(y,k){return [y,cuenta[y]||0,k];}).sort(function(a,b){return a[1]-b[1]||a[2]-b[2];}).map(function(y){return y[0];}); }
    if(!l.length) return porCubrir(id,d,s,mot);
    const a=l[0], cid=nuevoId('c'); anadir('Cambios',[cid,d,id,a,'',ahora(),'auto','','','','firmado',ahora(),'','','',tipo]); if(nu){ cuenta[a]=(cuenta[a]||0)+1; cuenta[id]--; }
    registro('','Relevo por ausencia',nom(ps,a)+' hace '+s+' del '+fmtCorto(d)+' en lugar de '+nom(ps,id)+', que '+mot+'.',d,cid);
    apunta(libra,id,s+' del '+fmtLargo(d)+' (lo hace '+nom(ps,a)+')'); apunta(toca,a,s+' del '+fmtLargo(d)+' en lugar de '+nom(ps,id)); m=motorServidor(C,ps); };
  if(N) for(let d=N.desde>h?N.desde:h;d<=N.hasta;d=D.add(d,1)){ const n=m.nucleoOf(d); if(n) n.lista.slice().forEach(function(id){ const mot=m.motivoNoNucleo(id,d); if(mot) relevo('nucleo',d,id,mot); }); }
  leerInc().filter(function(i){return i.estado==='aprobada'&&i.tipo!=='presente'&&i.hasta>=h&&en.indexOf(i.miembroId)>=0;}).forEach(function(i){ const id=i.miembroId;
    for(let d=i.desde>h?i.desde:h;d<=i.hasta&&d<=tope;d=D.add(d,1)){ if(m.imagOf(d).lista.indexOf(id)>=0) relevo('imaginaria',d,id,'está de '+m.ausente(id,d)); const f=m.finalOf(d); if(f&&f.fin.indexOf(id)>=0) porCubrir(id,d,'la guardia','está de '+m.ausente(id,d)); } });
  Object.keys(libra).forEach(function(id){ const l=libra[id]; avisar(id,l.length>1?'Ya no tienes '+l.length+' servicios':'Ya no tienes '+l[0].split(' del ')[0],'No haces '+l.join('; ni ')+'.'); });
  Object.keys(toca).forEach(function(id){ const l=toca[id]; avisar(id,l.length>1?'Te tocan '+l.length+' servicios nuevos':'Te toca '+l[0].split(' del ')[0],'Haces '+l.join('; y ')+', que no puede hacerlo.'); });
}
// ---------- cambio de guardia con imaginarias asociadas ----------
// Cada parte la firma quien la recibe; cuando están todas, se firman a la vez. Si alguien rechaza, se cancela todo.
function elServ(c){ return esNuc(c)?'el núcleo de reacción':esImag(c)?'la imaginaria':'la guardia'; }
function partesDe(c){ return c.grupo?leerCam().filter(function(x){return x.grupo===c.grupo;}):[c]; }
function principal(l){ return l.find(function(x){return !esParte(x);})||l[0]; }
// Lo que se le pidió a una persona, contado desde su lado: «que hicieras la guardia del… de…»
function peticion(ps,x,id){ const v=x.vuelta?fmtLargo(x.vuelta):'';
  return x.a===id?'que hicieras '+elServ(x)+' del '+fmtLargo(x.fecha)+' de '+nom(ps,x.de)+(v?' a cambio de la tuya del '+v:''):'que '+nom(ps,x.a)+' hiciera tu '+nomServ(x)+' del '+fmtLargo(x.fecha)+(v?' a cambio de la suya del '+v:''); }
// Un solo aviso por persona para todo el cambio, con la parte que le toca. fn(id, su parte, el cambio de guardia) devuelve [asunto, texto]
function avisarPartes(l,ps,menos,fn){
  const g=principal(l), ids=[]; [g].concat(l).forEach(function(x){ [x.de,x.a].forEach(function(id){ if(ids.indexOf(id)<0) ids.push(id); }); });
  ids.forEach(function(id){ if(id===menos) return; const suya=g.de===id||g.a===id?g:l.find(function(x){return x.a===id||x.de===id;}), t=fn(id,suya,g); avisar(id,t[0],t[1]); });
}
function avisarCancelado(l,ps,yo){ avisarPartes(l,ps,yo.id,function(id,x,g){
  return ['Cancelado: '+nomServ(x)+' del '+fmtCorto(x.fecha), yo.nombre+' ha cancelado la petición de '+peticion(ps,x,id)+'.'+(x!==g?' Hacía falta para el cambio de guardia de '+nom(ps,g.de)+' y '+nom(ps,g.a)+' del '+fmtCorto(g.fecha)+'.':'')+' El cuadrante se queda como estaba.']; }); }
function avisarRechazado(l,ps,yo,c){ avisarPartes(l,ps,yo.id,function(id,x,g){
  if(id===(g.autor||g.de)) return ['Han rechazado tu cambio del '+fmtCorto(g.fecha), c===g||c.id===g.id?yo.nombre+' no puede hacer tu '+nomServ(g)+' del '+fmtLargo(g.fecha)+'. Puedes pedírselo a otra persona.'
    :yo.nombre+' no puede hacer '+elServ(c)+' del '+fmtLargo(c.fecha)+' de '+nom(ps,c.de)+', que hacía falta para tu cambio de guardia del '+fmtCorto(g.fecha)+' con '+nom(ps,g.a)+'. Se cancela el cambio entero.'];
  return ['Cancelado: '+nomServ(x)+' del '+fmtCorto(x.fecha), yo.nombre+' ha rechazado su parte, así que se cancela la petición de '+peticion(ps,x,id)+'. El cuadrante se queda como estaba.']; }); }
// Al anular una guardia cambiada se anulan también las imaginarias y núcleos que se cambiaron por ella (los de hoy en adelante)
function anularPartes(c,por){ if(!c.grupo||esParte(c)) return []; const l=partesDe(c).filter(function(x){return x.id!==c.id&&x.estado==='firmado'&&!x.anulado&&x.fecha>=hoy();}); l.forEach(function(x){ x._raw.Anulado='SI'; x._raw.AnuladoEn=ahora(); x._raw.AnuladoPor=por; guardarObj('Cambios',x._raw); }); return l; }
function avisarAnulado(c,l,ps,menos,quien){ avisarPartes([c].concat(l),ps,menos,function(id,x){
  return ['Se ha anulado tu cambio de '+nomServ(x)+' del '+fmtCorto(x.fecha), x.id===c.id?quien+' el cambio de '+nomServ(c)+' del '+fmtLargo(c.fecha)+(c.vuelta?' y el '+fmtLargo(c.vuelta):'')+' entre '+nom(ps,c.de)+' y '+nom(ps,c.a)+'. Vuelve a quedar como estaba'+(l.length?', también '+l.map(function(z){return elServ(z)+' del '+fmtCorto(z.fecha);}).join(' y '):'')+'.'
    :quien+' el cambio de guardia de '+nom(ps,c.de)+' y '+nom(ps,c.a)+' del '+fmtCorto(c.fecha)+', así que '+elServ(x)+' del '+fmtLargo(x.fecha)+' vuelve a ser de '+nom(ps,x.de)+'.']; }); }
function cancelarGrupo(g,menos){
  leerCam().filter(function(x){return x.grupo===g&&(x.estado==='pendiente'||x.estado==='aceptado'||x.estado==='espera');}).forEach(function(x){
    if(menos&&x.id===menos) return; x._raw.Estado='cancelado'; x._raw.FirmadoEn=ahora(); guardarObj('Cambios',x._raw); });
}
function responderGrupo(c,P,yo,C,ps,fin,firmaValida){
  if(!P.aceptar){
    c._raw.Estado='rechazado'; c._raw.FirmadoEn=ahora(); guardarObj('Cambios',c._raw);
    cancelarGrupo(c.grupo,c.id); avisarRechazado(partesDe(c),ps,yo,c);
    registro(yo.id,'Cambio rechazado',yo.nombre+' rechaza hacer '+(esParte(c)?'el '+nomServ(c).replace('imaginaria','servicio de imaginaria'):'la guardia')+' del '+fmtCorto(c.fecha)+' de '+nom(ps,c.de)+'. Se cancela todo el cambio.',c.fecha,c.id);
    bump(); return fin();
  }
  const f2=firmaValida(P.firma);
  if(c.fecha<hoy()) throw new Error('Ese día ya ha pasado.');
  anadir('Firmas',[c.id,'a',f2,ahora()]);
  c._raw.Estado='aceptado'; c._raw.FirmadoEn=ahora(); guardarObj('Cambios',c._raw);
  // quien acepta la guardia también firma las partes suyas (las que cede y las que asume)
  if(!esParte(c)) leerCam().filter(function(x){return x.grupo===c.grupo&&esParte(x)&&(x.de===yo.id||x.a===yo.id);}).forEach(function(x){
    const fs=firmasDe(x.id);
    if(x.de===yo.id&&!fs.some(function(f){return f.Rol==='de';})) anadir('Firmas',[x.id,'de',f2,ahora()]);
    if(x.a===yo.id&&x.estado==='pendiente'){ anadir('Firmas',[x.id,'a',f2,ahora()]); x._raw.Estado='aceptado'; x._raw.FirmadoEn=ahora(); guardarObj('Cambios',x._raw); } });
  registro(yo.id,'Parte del cambio firmada',yo.nombre+' acepta y firma hacer '+(esParte(c)?'el '+nomServ(c)+' del '+fmtCorto(c.fecha)+' en lugar de '+nom(ps,c.de):'la guardia del '+fmtCorto(c.fecha)+' de '+nom(ps,c.de))+'.',c.fecha,c.id);
  cerrarGrupo(c.grupo,C,ps,yo);
  bump(); return fin();
}
// Si ya han firmado todos, se comprueba todo junto y se aplica
function cerrarGrupo(g,C,ps,yo){
  const partes=leerCam().filter(function(x){return x.grupo===g;}), gu=partes.find(function(x){return !esParte(x);});
  if(!gu||partes.some(function(x){return x.estado!=='aceptado';})) return false;
  const m=motorServidor(C,ps), f=m.finalOf(gu.fecha);
  const fallo=function(t){ partes.forEach(function(x){ x._raw.Estado='cancelado'; guardarObj('Cambios',x._raw); }); avisarPartes(partes,ps,'',function(id,x){ return ['No se ha podido aplicar el cambio del '+fmtCorto(x.fecha),t]; }); registro('','Cambio cancelado','No se ha podido aplicar el cambio de '+nom(ps,gu.de)+' y '+nom(ps,gu.a)+' del '+fmtCorto(gu.fecha)+': '+t,gu.fecha,gu.id); return false; };
  if(!f||f.fin.indexOf(gu.de)<0||f.fin.indexOf(gu.a)>=0) return fallo('El cuadrante ha cambiado ese día mientras se firmaba.');
  const st=estadoMotor(C,ps), sws=partes.map(function(x){return {id:x.id,tipo:x.tipo,fecha:x.fecha,de:x.de,a:x.a,vuelta:x.vuelta};});
  const restoN=problemasNucleoNuevos(st,sws,hoy()); if(restoN.length) return fallo('El núcleo de reacción ya no cuadra ('+restoN.map(function(p){return nom(ps,p.id)+' el '+fmtCorto(p.dia)+': '+p.motivo;}).join('; ')+'). Hay que pedirlo de nuevo.');
  const resto=problemasImagNuevos(st,sws,hoy()); if(resto.length) return fallo('Las imaginarias ya no cuadran ('+resto.map(function(p){return nom(ps,p.id)+' el '+fmtCorto(p.dia)+': '+p.motivo;}).join('; ')+'). Hay que pedirlo de nuevo.');
  const so=solape(C,ps,gu);
  partes.forEach(function(x){ x._raw.Estado=so?'espera':'firmado'; x._raw.FirmadoEn=ahora(); if(x.id===gu.id) x._raw.Espera=so?JSON.stringify(so):''; guardarObj('Cambios',x._raw); }); encolar('cambioFirmado',{id:gu.id,menos:yo.id});
  registro('',so?'Cambio firmado (en espera)':'Cambio firmado','Firmado por todos el cambio: '+nom(ps,gu.a)+' hace la guardia del '+fmtCorto(gu.fecha)+' de '+nom(ps,gu.de)+(gu.vuelta?' y '+nom(ps,gu.de)+' la del '+fmtCorto(gu.vuelta):'')+'; '+partes.filter(esParte).map(function(x){return nom(ps,x.a)+' hace '+(esNuc(x)?'el núcleo de reacción':'la imaginaria')+' del '+fmtCorto(x.fecha)+' en lugar de '+nom(ps,x.de);}).join('; ')+'.'+(so?' En espera: '+textoSolape(ps,so)+'.':''),gu.fecha,gu.id);
  return true;
}
function revisarEspera(C,ps){
  let hecho=false;
  leerCam().filter(function(c){return c.estado==='espera'&&!c.anulado&&!esParte(c);}).sort(function(a,b){return a.creado<b.creado?-1:1;}).forEach(function(c){
    const m=motorServidor(C,ps), f=m.finalOf(c.fecha);
    if(!f||f.fin.indexOf(c.de)<0||f.fin.indexOf(c.a)>=0) return;
    if(c.vuelta){ const g=m.finalOf(c.vuelta); if(!g||g.fin.indexOf(c.a)<0||g.fin.indexOf(c.de)>=0) return; }
    if(solape(C,ps,c)) return;
    // el cambio que resolvió el solape: el más reciente firmado que movió esa guardia
    let enl='';
    (Array.isArray(c.espera)?c.espera:c.espera?[c.espera]:[]).forEach(function(e){
      const r=leerCam().filter(function(x){return x.estado==='firmado'&&!x.anulado&&x.id!==c.id&&((x.de===e.id&&x.fecha===e.dia)||(x.a===e.id&&x.vuelta===e.dia));}).sort(function(a,b){return a.creado<b.creado?1:-1;})[0];
      if(r){ if(!enl) enl=r.id; r._raw.Enlace=c.id; guardarObj('Cambios',r._raw); } });
    c._raw.Estado='firmado'; c._raw.Enlace=enl; guardarObj('Cambios',c._raw);
    if(c.grupo) leerCam().filter(function(x){return x.grupo===c.grupo&&esParte(x)&&x.estado==='espera';}).forEach(function(x){ x._raw.Estado='firmado'; guardarObj('Cambios',x._raw); });
    registro('','Cambio en espera aplicado','Se aplica el cambio de '+nom(ps,c.de)+' y '+nom(ps,c.a)+' del '+fmtCorto(c.fecha)+(c.vuelta?' (devolución el '+fmtCorto(c.vuelta)+')':'')+': ya no hay guardias seguidas.'+(enl?' Queda como cambio triple.':''),c.fecha,c.id);
    avisarPartes(partesDe(c),ps,'',function(id,x){ return ['Ya está en vigor el cambio del '+fmtCorto(x.fecha),'Estaba en espera y ya se ha aplicado: '+nom(ps,x.a)+' hace '+elServ(x)+' del '+fmtLargo(x.fecha)+' de '+nom(ps,x.de)+(x.vuelta?' y '+nom(ps,x.de)+' la del '+fmtLargo(x.vuelta):'')+'.']; });
    hecho=true;
  });
  if(hecho) bump();
}
// Lista los motivos por los que estas personas no pueden hacer presente / tiro en esas fechas
function conflictosPresente(C,ps,ids,de,ha){
  const m=motorServidor(C,ps), out=[];
  ids.forEach(function(id){ for(let d=de;d<=ha;d=m.D.add(d,1)){ const c=m.conflictoPresente(id,d); if(c){ out.push(nom(ps,id)+' '+c+' el '+fmtCorto(d)); break; } } });
  return out;
}
function fmtMes(mes){ return ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'][+mes.slice(5,7)-1]+' '+mes.slice(0,4); }
function telValido(t){ t=String(t||'').trim(); if(t&&!/^\+?[\d\s().-]{6,20}$/.test(t)) throw new Error('Ese teléfono no parece válido.'); return t; }
// Cambiar el orden a partir de un día: se guarda el orden actual como válido hasta el día anterior
function cortarOrden(desde,ps,C,yo){
  if(!desde) return '';
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(desde))) throw new Error('Fecha no válida (a partir de).');
  const D=crearMotor({}).D, hasta=D.add(desde,-1), h=leerOrdenHist(), ult=h.length?h[h.length-1].hasta:'';
  if(C.AnclaFecha&&desde<=C.AnclaFecha) return '';
  if(ult&&hasta<ult) throw new Error('Ya hay un cambio de orden a partir del '+fmtCorto(D.add(ult,1))+'. Solo se puede cambiar el orden a partir de esa fecha o de una posterior.');
  if(hasta!==ult) anadir('OrdenHist',[hasta,JSON.stringify(enCuadrante(ps).map(function(p){return p.id;})),yo.id,ahora()]);
  return ' a partir del '+fmtCorto(desde)+' (antes de ese día se mantiene el orden anterior)';
}
function registro(autor,tipo,texto,dia,ref){ anadir('Registro',[ahora(),autor,tipo,texto,dia||'',ref||'']); }
function fmtCorto(d){ const m=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic']; return (+d.slice(8))+' '+m[+d.slice(5,7)-1]; }
function fmtLargo(d){ const s=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'], m=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre']; const x=new Date(Date.UTC(+d.slice(0,4),+d.slice(5,7)-1,+d.slice(8))); return s[x.getUTCDay()]+' '+(+d.slice(8))+' de '+m[+d.slice(5,7)-1]+' de '+d.slice(0,4); }
function rango(i){ return i.hasta&&i.hasta!==i.desde?fmtCorto(i.desde)+' – '+fmtCorto(i.hasta):fmtCorto(i.desde); }
function puedeMaster(p,C){ return !p.visor&&(p.master||p.id===C.Propietario); }
// Lo que recibe la app de un cuadrante. Las fotos llevan ya calculado el turno base de cada día.
function estado(yoId){
  const ps=personas(), C=cfg(), p=ps.find(function(x){return x.id===yoId;}), M=puedeMaster(p,C), ops=M?opcionesDe(p,C):[], prop=p.id===C.Propietario;
  const limpiar=function(o){ const x=Object.assign({},o); delete x._row; delete x._raw; return x; };
  const m=motorServidor(C,ps), D=m.D, h=hoy(), fotos={}; let mes=(C.AnclaFecha>D.add(h,-370)?C.AnclaFecha:D.add(h,-370)).slice(0,7); const ult=D.add(h,200).slice(0,7);
  while(mes<=ult){ const f=m.fotoMes(mes); if(f) fotos[mes]=f; mes=D.add(mes+'-28',7).slice(0,7); }
  const firm={}; leer('Firmas').forEach(function(f){ firm[f.CambioId]=1; });
  return {
    yo:{id:p.id,nombre:p.nombre,visor:!!p.visor&&!prop,puedeMaster:M,propietario:prop,email:p.email||'',telefono:p.telefono||'',visible:p.visible,visto:p.visto||'',opciones:ops}, opcionesMaster:OPCIONES_MASTER, master:M,
    bloqueos:(function(){ const b=leerBloqueos(), o={}; Object.keys(b).forEach(function(k){ o[k]={autor:b[k].autor,fecha:b[k].fecha}; }); return o; })(), fotos:fotos,
    personas:ps.map(function(x){ const o={id:x.id,nombre:x.nombre,orden:x.orden,master:!x.visor&&(x.master||x.id===C.Propietario),visor:!!x.visor}; if(prop) o.quitados=x.quitados||[]; if(M||x.id===p.id||(x.visible&&activa('contactos'))){ o.email=x.email||''; o.telefono=x.telefono||''; } return o; }),
    ordenHist:leerOrdenHist().map(limpiar),
    config:{ancla:{fecha:C.AnclaFecha,miembroId:C.AnclaId},horaInicio:C.HoraInicio||'08:00',navidad:navidad(C),propietario:C.Propietario,festivos:festivos(C),nucleo:nucleo(C),nucleoFijo:nucleo(C)?nucleoFijo(C):null,sistemas:(H.motor||{}).sistemas||null},
    inc:leerInc().filter(function(i){return M||i.miembroId===p.id||i.estado==='aprobada';}).map(limpiar).map(function(i){ if(!M&&i.miembroId!==p.id) delete i.nota; return i; }),
    coberturas:leerCob().map(limpiar), sorteos:sorteosPara(p,C,ps),
    ed:(function(){ const e=leerEd(); Object.keys(e).forEach(function(k){ delete e[k]._row; }); return e; })(),
    cambios:leerCam().map(function(c){ const x=limpiar(c); if(c.espera) x.esperaTxt=textoSolape(ps,c.espera); x.tienePdf=!!firm[c.id]&&c.estado==='firmado'&&(M||c.de===p.id||c.a===p.id); delete x.pdfId; return x; }),
    reg:M&&ops.indexOf('registro')>=0?leer('Registro').slice().sort(function(a,b){return a.Fecha<b.Fecha?1:-1;}).map(function(r){ return {t:r.Fecha,autor:r.AutorId,tipo:r.Tipo,texto:r.Texto,dia:r.Dia,ref:r.Ref}; }):[],
    funciones:Object.fromEntries(Object.keys(FUNCIONES).map(function(k){return [k,activa(k)];})), version:String(H.version), hoy:h };
}
function accionAut(a,P,yoId){
  let ps=personas(); const yo=ps.find(function(x){return x.id===yoId;}); if(!yo) throw new Error('No tienes acceso a este cuadrante.'); let C=cfg(); const M=puedeMaster(yo,C);
  // El visor solo puede ver el cuadrante
  if(yo.visor&&['visto','setEmail'].indexOf(a)<0) throw new Error('Con un usuario visor solo se puede ver el cuadrante.');
  if(!false){ try{ asegurarNucleoFijo(); C=cfg(); }catch(_){} }
  const fin=function(extra){ mantener(); return extra||{}; };
  const soloMaster=function(op){ if(!M) throw new Error('Solo los Masters de este cuadrante pueden hacer esto.');
    if(op&&opcionesDe(yo,C).indexOf(op)<0) throw new Error('El propietario de la app no te ha activado esta opción: '+OPCIONES_MASTER[op].toLowerCase()+'.'); };
  const soloProp=function(){ if(yo.id!==C.Propietario) throw new Error('Solo el propietario de la app puede hacer esto.'); };
  const fecha=function(s,campo){ if(!/^\d{4}-\d{2}-\d{2}$/.test(String(s||''))) throw new Error('Fecha no válida'+(campo?' ('+campo+')':'')+'.'); return s; };
  const existe=function(id){ if(!ps.some(function(x){return x.id===id;})) throw new Error('Integrante no válido.'); return id; };
  const firmaValida=function(f){ if(!activa('firma')) return ''; f=String(f||''); if(!/^data:image\/(png|jpeg);base64,[A-Za-z0-9+\/=]+$/.test(f)) throw new Error('Falta la firma. Firma en el recuadro.'); if(f.length>49000) throw new Error('La firma es demasiado grande. Bórrala y firma de nuevo.'); return f; };
  const nec=funcionDe(a,P); if(nec&&!activa(nec)) throw new Error('«'+FUNCIONES[nec].n+'» está desactivado en este cuadrante.');
  switch(a){

    // Hasta dónde ha leído el registro esta persona (se guarda en la hoja para que no se pierda al cerrar la app)
    case 'visto': {
      const t=String(P.t||''); if(!/^\d{4}-\d{2}-\d{2}T/.test(t)) throw new Error('Fecha no válida.');
      if(t>(yo.visto||'')){ yo.visto=t; escribir('Personas',yo._row,filaPersona(yo)); }
      return {visto:yo.visto};
    }
    case 'setEmail': {
      if(P.email!==undefined){ const em=String(P.email||'').trim(); if(em&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) throw new Error('Ese correo no parece válido.'); yo.email=em; }
      if(P.telefono!==undefined) yo.telefono=telValido(P.telefono);
      if(P.visible!==undefined) yo.visible=!!P.visible;
      escribir('Personas',yo._row,filaPersona(yo)); return fin();
    }
    case 'setContacto': {
      soloMaster('integrantes'); const p=ps.find(function(x){return x.id===P.id;}); if(!p) throw new Error('Integrante no válido.');
      const em=String(P.email||'').trim(); if(em&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) throw new Error('Ese correo no parece válido.');
      p.email=em; p.telefono=telValido(P.telefono); escribir('Personas',p._row,filaPersona(p));
      registro(yo.id,'Integrantes',yo.nombre+' actualiza el teléfono y el correo de '+p.nombre,''); bump(); return fin();
    }

    // ----- cambios de guardia entre integrantes (con firma de los dos) -----
    case 'addCambio': {
      const d=fecha(P.fecha,'guardia'), a2=existe(P.a), v=P.vuelta?fecha(P.vuelta,'devolución'):null, f1=firmaValida(P.firma);
      if(d<hoy()) throw new Error('No puedes cambiar un servicio pasado.');
      if(P.tipo==='nucleo'){
        if(!enCuadrante(ps).some(function(x){return x.id===a2;})) throw new Error('Tu compañero no está en el cuadrante.');
        const sw={tipo:'nucleo',fecha:d,de:yo.id,a:a2};
        const err=errorCambioNucleo(motorServidor(C,ps),sw,function(id){return nom(ps,id);}); if(err) throw new Error(err);
        if(leerCam().some(function(c){return esNuc(c)&&c.estado==='pendiente'&&c.de===yo.id&&c.fecha===d;})) throw new Error('Ya tienes una solicitud pendiente para ese núcleo.');
        const id=nuevoId('c');
        anadir('Cambios',[id,d,yo.id,a2,'',ahora(),yo.id,'','','','pendiente','','','','','nucleo']);
        anadir('Firmas',[id,'de',f1,ahora()]);
        encolar('cambioPendiente',{id:id});
        registro(yo.id,'Solicitud de cambio de núcleo',yo.nombre+' pide a '+nom(ps,a2)+' que haga su núcleo de reacción del '+fmtCorto(d)+'. Pendiente de su firma.',d,id);
        bump(); return fin();
      }
      if(P.tipo==='imaginaria'){
        if(!enCuadrante(ps).some(function(x){return x.id===a2;})) throw new Error('Tu compañero no está en el cuadrante.');
        const sw={tipo:'imaginaria',fecha:d,de:yo.id,a:a2,vuelta:v};
        const err=errorCambioImag(motorServidor(C,ps),sw,function(id){return nom(ps,id);}); if(err) throw new Error(err);
        if(leerCam().some(function(c){return esImag(c)&&c.estado==='pendiente'&&c.de===yo.id&&c.fecha===d;})) throw new Error('Ya tienes una solicitud pendiente para esa imaginaria.');
        const id=nuevoId('c');
        anadir('Cambios',[id,d,yo.id,a2,v||'',ahora(),yo.id,'','','','pendiente','','','','','imaginaria']);
        anadir('Firmas',[id,'de',f1,ahora()]);
        encolar('cambioPendiente',{id:id});
        registro(yo.id,'Solicitud de cambio de imaginaria',yo.nombre+' pide a '+nom(ps,a2)+' que haga su imaginaria del '+fmtCorto(d)+(v?' a cambio de la del '+fmtCorto(v):'')+'. Pendiente de su firma.',d,id);
        bump(); return fin();
      }
      const m=motorServidor(C,ps), f=m.finalOf(d);
      if(!f||f.fin.indexOf(yo.id)<0) throw new Error('Ese día no estás de guardia.');
      if(f.fin.indexOf(a2)>=0) throw new Error('Tu compañero ya está de guardia ese día.');
      if(!enCuadrante(ps).some(function(x){return x.id===a2;})) throw new Error('Tu compañero no está en el cuadrante.');
      if(v){ const g=m.finalOf(v); if(!g||g.fin.indexOf(a2)<0||g.fin.indexOf(yo.id)>=0) throw new Error('La devolución no es válida: ese día tu compañero no está de guardia o ya lo estás tú.'); }
      sinAusencia(C,ps,[[a2,d],[yo.id,v]]); sinChoque(C,ps,a2,d,f.fin.indexOf(yo.id)); if(v) sinChoque(C,ps,yo.id,v,m.finalOf(v).fin.indexOf(a2));
      if(leerCam().some(function(c){return !esParte(c)&&(c.estado==='pendiente'||c.estado==='aceptado')&&c.de===yo.id&&c.fecha===d;})) throw new Error('Ya tienes una solicitud pendiente para ese día.');
      // Imaginarias que el cambio deja mal: hay que nombrar a quién las hace (y lo firmarán los dos)
      const gsw={id:'g',tipo:'guardia',fecha:d,de:yo.id,a:a2,vuelta:v};
      const imgs=(P.imag||[]).map(function(x,k){ return {id:'i'+k,tipo:'imaginaria',fecha:fecha(x.dia,'imaginaria'),de:existe(x.de),a:existe(x.a),vuelta:null}; });
      const st0=estadoMotor(C,ps), probs=problemasImagNuevos(st0,[gsw],hoy());
      const corto=function(p){ return nom(ps,p.id)+' quedaría de imaginaria el '+fmtCorto(p.dia)+' y '+p.motivo; };
      probs.forEach(function(p){ if(!imgs.some(function(x){return x.fecha===p.dia&&x.de===p.id;})) throw new Error(corto(p)+'. Elige quién hará esa imaginaria para poder pedir el cambio.'); });
      const m1=motorCon(st0,[gsw]);
      imgs.forEach(function(x){ if(!probs.some(function(p){return p.dia===x.fecha&&p.id===x.de;})) throw new Error('Esa imaginaria no hace falta cambiarla.');
        const e=errorCambioImag(m1,x,function(id){return nom(ps,id);}); if(e) throw new Error(e); });
      const resto=problemasImagNuevos(st0,[gsw].concat(imgs),hoy()); if(resto.length) throw new Error(resto.map(corto).join('; ')+'. Elige a otra persona para esa imaginaria.');
      // Núcleo de reacción que el cambio deja mal: lo hace quien hace el cambio o se cambia con otro compañero (que firma)
      const nucs=(P.nucleo||[]).map(function(x,k){ return {id:'n'+k,tipo:'nucleo',fecha:fecha(x.dia,'núcleo'),de:existe(x.de),a:existe(x.a),vuelta:null}; });
      const pN=problemasNucleoNuevos(st0,[gsw].concat(imgs),hoy()), cortoN=function(p){ return nom(ps,p.id)+' está de núcleo de reacción el '+fmtCorto(p.dia)+' y '+p.motivo; };
      pN.forEach(function(p){ if(!nucs.some(function(x){return x.fecha===p.dia&&x.de===p.id;})) throw new Error(cortoN(p)+'. Elige quién hará ese núcleo para poder pedir el cambio.'); });
      const m2=motorCon(st0,[gsw].concat(imgs));
      nucs.forEach(function(x){ if(!pN.some(function(p){return p.dia===x.fecha&&p.id===x.de;})) throw new Error('Ese núcleo no hace falta cambiarlo.');
        const e=errorCambioNucleo(m2,x,function(id){return nom(ps,id);}); if(e) throw new Error(e); });
      const restoN=problemasNucleoNuevos(st0,[gsw].concat(imgs,nucs),hoy()); if(restoN.length) throw new Error(restoN.map(cortoN).join('; ')+'. Elige a otra persona para ese núcleo.');
      const partes=imgs.concat(nucs);
      const so=solape(C,ps,{fecha:d,de:yo.id,a:a2,vuelta:v});
      const id=nuevoId('c');
      anadir('Cambios',[id,d,yo.id,a2,v||'',ahora(),yo.id,'','','','pendiente','','',so?JSON.stringify(so):'','','guardia',partes.length?id:'']);
      anadir('Firmas',[id,'de',f1,ahora()]);
      encolar('cambioPendiente',{id:id});
      partes.forEach(function(x){ const iid=nuevoId('c'), mia=x.a===yo.id;
        anadir('Cambios',[iid,x.fecha,x.de,x.a,'',ahora(),yo.id,'','','',mia?'aceptado':'pendiente',mia?ahora():'','','','',x.tipo,id]);
        if(x.de===yo.id) anadir('Firmas',[iid,'de',f1,ahora()]);
        if(mia) anadir('Firmas',[iid,'a',f1,ahora()]);
        if(!mia&&x.a!==a2) encolar('cambioPendiente',{id:iid}); });
      registro(yo.id,'Solicitud de cambio',yo.nombre+' pide a '+nom(ps,a2)+' que haga su guardia del '+fmtCorto(d)+(v?' a cambio de la del '+fmtCorto(v):'')+'. Pendiente de su firma.'+(partes.length?' Incluye '+partes.map(function(x){return 'que '+nom(ps,x.a)+' haga '+(esNuc(x)?'el núcleo de reacción':'la imaginaria')+' del '+fmtCorto(x.fecha)+' en lugar de '+nom(ps,x.de);}).join(' y ')+' (tienen que firmar).':'')+(so?' Quedará en espera: '+textoSolape(ps,so)+'.':''),d,id);
      bump(); return fin();
    }
    case 'responderCambio': {
      const c=leerCam().find(function(x){return x.id===P.id;}); if(!c) throw new Error('Esa solicitud ya no existe.');
      if(c.a!==yo.id) throw new Error('Esta solicitud no es para ti.');
      if(c.estado!=='pendiente') throw new Error('Esta solicitud ya está '+c.estado+'.');
      if(c.grupo) return responderGrupo(c,P,yo,C,ps,fin,firmaValida);
      if(!P.aceptar){
        c.Estado='rechazado'; c._raw.Estado='rechazado'; c._raw.FirmadoEn=ahora(); guardarObj('Cambios',c._raw);
        registro(yo.id,'Cambio rechazado',yo.nombre+' rechaza hacer la guardia del '+fmtCorto(c.fecha)+' de '+nom(ps,c.de)+'.',c.fecha,c.id);
        avisar(c.de,'Han rechazado tu cambio del '+fmtCorto(c.fecha),yo.nombre+' no puede hacer tu '+nomServ(c)+' del '+fmtLargo(c.fecha)+'. Puedes pedírselo a otra persona.');
        bump(); return fin();
      }
      const f2=firmaValida(P.firma);
      if(c.fecha<hoy()) throw new Error('Ese día ya ha pasado.');
      if(esNuc(c)){
        const err=errorCambioNucleo(motorServidor(C,ps),c,function(id){return nom(ps,id);}); if(err) throw new Error(err+' La solicitud no se puede aceptar.');
        anadir('Firmas',[c.id,'a',f2,ahora()]);
        c._raw.Estado='firmado'; c._raw.FirmadoEn=ahora(); guardarObj('Cambios',c._raw);
        encolar('cambioFirmado',{id:c.id,menos:yo.id});
        registro(yo.id,'Cambio de núcleo firmado',nom(ps,c.de)+' y '+yo.nombre+' firman el cambio: '+yo.nombre+' hace el núcleo de reacción del '+fmtCorto(c.fecha)+'.',c.fecha,c.id);
        bump(); return fin();
      }
      if(esImag(c)){
        const err=errorCambioImag(motorServidor(C,ps),c,function(id){return nom(ps,id);}); if(err) throw new Error(err+' La solicitud no se puede aceptar.');
        anadir('Firmas',[c.id,'a',f2,ahora()]);
        c._raw.Estado='firmado'; c._raw.FirmadoEn=ahora(); guardarObj('Cambios',c._raw);
        encolar('cambioFirmado',{id:c.id,menos:yo.id});
        registro(yo.id,'Cambio de imaginaria firmado',nom(ps,c.de)+' y '+yo.nombre+' firman el cambio: '+yo.nombre+' hace la imaginaria del '+fmtCorto(c.fecha)+(c.vuelta?' y '+nom(ps,c.de)+' la del '+fmtCorto(c.vuelta):'')+'.',c.fecha,c.id);
        bump(); return fin();
      }
      const m=motorServidor(C,ps), f=m.finalOf(c.fecha);
      if(!f||f.fin.indexOf(c.de)<0) throw new Error(nom(ps,c.de)+' ya no está de guardia ese día. La solicitud no se puede aceptar.');
      if(f.fin.indexOf(yo.id)>=0) throw new Error('Ya estás de guardia ese día.');
      if(c.vuelta){ const g=m.finalOf(c.vuelta); if(!g||g.fin.indexOf(yo.id)<0||g.fin.indexOf(c.de)>=0) throw new Error('La devolución ya no es válida: el cuadrante ha cambiado ese día.'); }
      sinAusencia(C,ps,[[yo.id,c.fecha],[c.de,c.vuelta]]); sinChoque(C,ps,yo.id,c.fecha,f.fin.indexOf(c.de)); if(c.vuelta) sinChoque(C,ps,c.de,c.vuelta,m.finalOf(c.vuelta).fin.indexOf(yo.id));
      sinProblemaImag(C,ps,c);
      sinProblemaNucleo(C,ps,c);
      const so=solape(C,ps,c);
      anadir('Firmas',[c.id,'a',f2,ahora()]);
      c._raw.Estado=so?'espera':'firmado'; c._raw.FirmadoEn=ahora(); c._raw.Espera=so?JSON.stringify(so):''; guardarObj('Cambios',c._raw);
      encolar('cambioFirmado',{id:c.id,menos:yo.id});
      registro(yo.id,so?'Cambio firmado (en espera)':'Cambio firmado',nom(ps,c.de)+' y '+yo.nombre+' firman el cambio: '+yo.nombre+' hace la guardia del '+fmtCorto(c.fecha)+(c.vuelta?' y '+nom(ps,c.de)+' la del '+fmtCorto(c.vuelta):'')+'.'+(so?' En espera: '+textoSolape(ps,so)+'.':''),c.fecha,c.id);
      bump(); return fin();
    }
    case 'cancelarCambio': {
      const c=leerCam().find(function(x){return x.id===P.id;}); if(!c) throw new Error('Esa solicitud ya no existe.');
      const mc=M&&opcionesDe(yo,C).indexOf('cambios')>=0;
      if(c.estado==='espera'){ if(c.de!==yo.id&&c.a!==yo.id&&!mc) throw new Error('Solo los dos interesados o un Master pueden cancelarlo.'); }
      else { if(c.de!==yo.id&&c.autor!==yo.id&&!mc) throw new Error('Solo quien la pidió puede cancelarla.'); if(c.estado!=='pendiente'&&c.estado!=='aceptado') throw new Error('Solo se pueden cancelar solicitudes pendientes.'); }
      if(c.grupo){ const l=partesDe(c); cancelarGrupo(c.grupo); avisarCancelado(l,ps,yo); registro(yo.id,'Solicitud cancelada',yo.nombre+' cancela la solicitud de cambio del '+fmtCorto(c.fecha)+' y las imaginarias que iban con ella.',c.fecha,c.id); bump(); return fin(); }
      c._raw.Estado='cancelado'; c._raw.FirmadoEn=ahora(); guardarObj('Cambios',c._raw);
      registro(yo.id,'Solicitud cancelada',yo.nombre+' cancela la solicitud de cambio del '+fmtCorto(c.fecha)+' ('+nom(ps,c.de)+' → '+nom(ps,c.a)+').',c.fecha,c.id);
      avisarCancelado([c],ps,yo);
      bump(); return fin();
    }
    case 'cambioMaster': {
      soloMaster('cambios');
      const de=existe(P.de), a2=existe(P.a), d=fecha(P.fecha,'guardia'), v=P.vuelta?fecha(P.vuelta,'devolución'):null;
      if(de===a2) throw new Error('Las dos personas son la misma.');
      if(P.tipo==='nucleo'){
        const sw={tipo:'nucleo',fecha:d,de:de,a:a2};
        const err=errorCambioNucleo(motorServidor(C,ps),sw,function(id){return nom(ps,id);}); if(err) throw new Error(err);
        const id=nuevoId('c');
        anadir('Cambios',[id,d,de,a2,'',ahora(),yo.id,'','','','firmado',ahora(),'','','','nucleo']);
        registro(yo.id,'Cambio de núcleo (Master)',yo.nombre+' nombra a '+nom(ps,a2)+' núcleo de reacción del '+fmtCorto(d)+' en lugar de '+nom(ps,de),d,id);
        avisar(a2,'Te han nombrado núcleo de reacción el '+fmtCorto(d),yo.nombre+' (Master) te ha nombrado núcleo de reacción (localizada) el '+fmtLargo(d)+' en lugar de '+nom(ps,de)+'.');
        avisar(de,'Cambio en tu núcleo de reacción del '+fmtCorto(d),yo.nombre+' (Master) ha cambiado tu núcleo de reacción del '+fmtLargo(d)+': lo hará '+nom(ps,a2)+'.');
        bump(); return fin();
      }
      if(P.tipo==='imaginaria'){
        const sw={tipo:'imaginaria',fecha:d,de:de,a:a2,vuelta:v};
        const err=errorCambioImag(motorServidor(C,ps),sw,function(id){return nom(ps,id);}); if(err) throw new Error(err);
        const id=nuevoId('c');
        anadir('Cambios',[id,d,de,a2,v||'',ahora(),yo.id,'','','','firmado',ahora(),'','','','imaginaria']);
        registro(yo.id,'Cambio de imaginaria (Master)',yo.nombre+' nombra a '+nom(ps,a2)+' imaginaria del '+fmtCorto(d)+' en lugar de '+nom(ps,de)+(v?' (a cambio, '+nom(ps,de)+' hace la del '+fmtCorto(v)+')':''),d,id);
        avisar(a2,'Te han nombrado imaginaria el '+fmtCorto(d),yo.nombre+' (Master) te ha nombrado imaginaria el '+fmtLargo(d)+' en lugar de '+nom(ps,de)+'.'+(v?' A cambio, '+nom(ps,de)+' hará tu imaginaria del '+fmtLargo(v)+'.':''));
        avisar(de,'Cambio en tu imaginaria del '+fmtCorto(d),yo.nombre+' (Master) ha cambiado tu imaginaria del '+fmtLargo(d)+': la hará '+nom(ps,a2)+'.'+(v?' A cambio, tú harás su imaginaria del '+fmtLargo(v)+'.':''));
        bump(); return fin();
      }
      const m=motorServidor(C,ps), f=m.finalOf(d);
      if(!f||f.fin.indexOf(de)<0) throw new Error(nom(ps,de)+' no está de guardia el '+fmtCorto(d)+'.');
      if(f.fin.indexOf(a2)>=0) throw new Error(nom(ps,a2)+' ya está de guardia el '+fmtCorto(d)+'.');
      if(v){ const g=m.finalOf(v); if(!g||g.fin.indexOf(a2)<0) throw new Error(nom(ps,a2)+' no está de guardia el '+fmtCorto(v)+'.'); if(g.fin.indexOf(de)>=0) throw new Error(nom(ps,de)+' ya está de guardia el '+fmtCorto(v)+'.'); }
      sinAusencia(C,ps,[[a2,d],[de,v]]); sinChoque(C,ps,a2,d,f.fin.indexOf(de)); if(v) sinChoque(C,ps,de,v,m.finalOf(v).fin.indexOf(a2));
      sinSeguidas(C,ps,{fecha:d,de:de,a:a2,vuelta:v});
      sinProblemaImag(C,ps,{fecha:d,de:de,a:a2,vuelta:v});
      sinProblemaNucleo(C,ps,{fecha:d,de:de,a:a2,vuelta:v});
      const id=nuevoId('c');
      anadir('Cambios',[id,d,de,a2,v||'',ahora(),yo.id,'','','','firmado',ahora(),'','','','guardia']);
      registro(yo.id,'Cambio de guardia (Master)',yo.nombre+' cambia la guardia de '+nom(ps,de)+' del '+fmtCorto(d)+(v?' con la de '+nom(ps,a2)+' del '+fmtCorto(v):' a '+nom(ps,a2)),d,id);
      avisar(a2,'Te han puesto de guardia el '+fmtCorto(d),yo.nombre+' (Master) te ha puesto de guardia el '+fmtLargo(d)+' en lugar de '+nom(ps,de)+'.'+(v?' A cambio, '+nom(ps,de)+' hará tu guardia del '+fmtLargo(v)+'.':''));
      avisar(de,'Cambio en tu guardia del '+fmtCorto(d),yo.nombre+' (Master) ha cambiado tu guardia del '+fmtLargo(d)+': la hará '+nom(ps,a2)+'.'+(v?' A cambio, tú harás su guardia del '+fmtLargo(v)+'.':''));
      bump(); return fin();
    }
    case 'anularCambio': {
      soloMaster('cambios');
      const c=leerCam().find(function(x){return x.id===P.id;}); if(!c) throw new Error('Ese cambio ya no existe.');
      if(c.anulado) return fin();
      c._raw.Anulado='SI'; c._raw.AnuladoEn=ahora(); c._raw.AnuladoPor=yo.id; guardarObj('Cambios',c._raw);
      registro(yo.id,'Cambio anulado',yo.nombre+' anula el cambio del '+fmtCorto(c.fecha)+' ('+nom(ps,c.de)+' → '+nom(ps,c.a)+')',c.fecha,c.id);
      avisarAnulado(c,anularPartes(c,yo.id),ps,yo.id,yo.nombre+' (Master) ha anulado');
      bump(); return fin();
    }
    // ----- incidencias y solicitudes -----
    case 'solicitarInc': {
      if(!enCuadrante(ps).some(function(x){return x.id===yo.id;})) throw new Error('No estás en el cuadrante.');
      const ts=tipoSub(P); if(!SOLICITABLES[ts.tipo]) throw new Error('Tipo no válido.');
      const de=fecha(P.desde,'desde'), ha=P.hasta?fecha(P.hasta,'hasta'):de; if(ha<de) throw new Error('La fecha final es anterior a la inicial.');
      if(de<hoy()) throw new Error('No puedes solicitar días pasados.'); vacHabiles(C,ts.tipo,de,ha);
      const id=nuevoId('i');
      anadir('Incidencias',[id,yo.id,ts.tipo,de,ha,String(P.nota||'').slice(0,200),ahora(),yo.id,'pendiente','','',ts.subtipo]);
      encolar('solicitud',{id:id,que:'solicitada'});
      registro(yo.id,'Solicitud de '+descInc(ts),yo.nombre+' solicita '+descInc(ts)+': '+rango({desde:de,hasta:ha})+'. Pendiente de aprobar.',de,id);
      bump(); return fin();
    }
    case 'resolverInc': {
      soloMaster('aprobar'); const i=leerInc().find(function(x){return x.id===P.id;}); if(!i) throw new Error('Esa solicitud ya no existe.');
      if(i.estado!=='pendiente') throw new Error('Esa solicitud ya está '+i.estado+'.');
      i._raw.Estado=P.aprobar?'aprobada':'rechazada'; i._raw.ResueltoPor=yo.id; i._raw.ResueltoEn=ahora(); guardarObj('Incidencias',i._raw);
      encolar('solicitud',{id:i.id,que:P.aprobar?'aprobada':'rechazada'});
      registro(yo.id,P.aprobar?'Solicitud aprobada':'Solicitud rechazada',yo.nombre+(P.aprobar?' aprueba ':' rechaza ')+'la solicitud de '+descInc(i)+' de '+nom(ps,i.miembroId)+': '+rango(i)+'.',i.desde,i.id);
      bump(); return fin();
    }
    case 'cancelarSolicitud': {
      const i=leerInc().find(function(x){return x.id===P.id;}); if(!i) throw new Error('Esa solicitud ya no existe.');
      if(i.miembroId!==yo.id||i.estado!=='pendiente') throw new Error('Solo puedes cancelar tus solicitudes pendientes.');
      i._raw.Estado='cancelada'; i._raw.ResueltoPor=yo.id; i._raw.ResueltoEn=ahora(); guardarObj('Incidencias',i._raw);
      registro(yo.id,'Solicitud cancelada',yo.nombre+' cancela su solicitud de '+descInc(i)+': '+rango(i),i.desde,i.id);
      bump(); return fin();
    }
    case 'addInc': {
      soloMaster('incidencias'); const mid=existe(P.miembroId); const ts=tipoSub(P); if(!TIPOS[ts.tipo]) throw new Error('Tipo no válido.');
      const de=fecha(P.desde,'desde'), ha=P.hasta?fecha(P.hasta,'hasta'):de; if(ha<de) throw new Error('La fecha final es anterior a la inicial.');
      vacHabiles(C,ts.tipo,de,ha);
      if(ts.tipo==='presente'){ const e=conflictosPresente(C,ps,[mid],de,ha); if(e.length) throw new Error('No se puede poner presente / tiro: '+e.join('; ')+'.'); }
      const id=nuevoId('i');
      anadir('Incidencias',[id,mid,ts.tipo,de,ha,String(P.nota||'').slice(0,200),ahora(),yo.id,'aprobada',yo.id,ahora(),ts.subtipo]);
      registro(yo.id,'Incidencia',yo.nombre+' registra '+descInc(ts)+' de '+nom(ps,mid)+': '+rango({desde:de,hasta:ha}),de,id);
      avisar(mid,(ts.tipo==='presente'?'Te han nombrado de presente / tiro':'Te han registrado '+descInc(ts))+' · '+fmtCorto(de),yo.nombre+' (Master) te ha puesto '+(ts.tipo==='presente'?'de presente / tiro (7–15 h)':descInc(ts))+' '+(ha!==de?'del '+fmtLargo(de)+' al '+fmtLargo(ha):'el '+fmtLargo(de))+'.'+(P.nota?'\n\nNota: '+String(P.nota).slice(0,200):''));
      bump(); return fin();
    }
    case 'addPresentes': {
      soloMaster('incidencias'); const ids=(P.ids||[]).map(existe); if(!ids.length) throw new Error('Elige al menos un integrante.');
      const de=fecha(P.desde,'desde'), ha=P.hasta?fecha(P.hasta,'hasta'):de; if(ha<de) throw new Error('La fecha final es anterior a la inicial.');
      const e=conflictosPresente(C,ps,ids,de,ha); if(e.length) throw new Error('No se puede poner presente / tiro: '+e.join('; ')+'.');
      ids.forEach(function(mid){ anadir('Incidencias',[nuevoId('i'),mid,'presente',de,ha,String(P.nota||'').slice(0,200),ahora(),yo.id,'aprobada',yo.id,ahora(),'']);
        avisar(mid,'Te han nombrado de presente / tiro · '+fmtCorto(de),yo.nombre+' (Master) te ha puesto de presente / tiro (7–15 h) '+(ha!==de?'del '+fmtLargo(de)+' al '+fmtLargo(ha):'el '+fmtLargo(de))+'.'+(P.nota?'\n\nNota: '+String(P.nota).slice(0,200):'')); });
      registro(yo.id,'Incidencia',yo.nombre+' pone presente / tiro a '+ids.length+' integrantes ('+ids.map(function(x){return nom(ps,x);}).join(', ')+'): '+rango({desde:de,hasta:ha}),de);
      bump(); return fin();
    }
    case 'updInc': {
      soloMaster('incidencias'); const i=leerInc().find(function(x){return x.id===P.id;}); if(!i) throw new Error('Esa incidencia ya no existe.');
      const ts=tipoSub({tipo:P.tipo||i.tipo,subtipo:P.subtipo!=null?P.subtipo:i.subtipo}); if(!TIPOS[ts.tipo]) throw new Error('Tipo no válido.');
      const de=fecha(P.desde||i.desde,'desde'), ha=fecha(P.hasta||P.desde||i.hasta,'hasta'); if(ha<de) throw new Error('La fecha final es anterior a la inicial.');
      if(i.tipo!==ts.tipo||i.desde!==de||i.hasta!==ha) vacHabiles(C,ts.tipo,de,ha); // las antiguas se pueden editar sin mover sus fechas
      if(ts.tipo==='presente'){ const otras=leerInc().filter(function(x){return x.id!==i.id;}); const m=crearMotor(estadoMotor(C,ps,{inc:otras}));
        for(let d=de;d<=ha;d=m.D.add(d,1)){ const c=m.conflictoPresente(i.miembroId,d); if(c) throw new Error('No se puede poner presente / tiro: '+nom(ps,i.miembroId)+' '+c+' el '+fmtCorto(d)+'.'); } }
      const antes=descInc(i)+' '+rango(i);
      i._raw.Tipo=ts.tipo; i._raw.Subtipo=ts.subtipo; i._raw.Desde=de; i._raw.Hasta=ha; if(P.nota!=null) i._raw.Nota=String(P.nota).slice(0,200); guardarObj('Incidencias',i._raw);
      registro(yo.id,'Incidencia editada',yo.nombre+' modifica '+antes+' de '+nom(ps,i.miembroId)+' → '+descInc(ts)+' '+rango({desde:de,hasta:ha}),de,i.id);
      avisar(i.miembroId,'Han modificado tu '+descInc(ts),yo.nombre+' (Master) ha modificado tu '+antes+'. Ahora: '+descInc(ts)+' '+(ha!==de?'del '+fmtLargo(de)+' al '+fmtLargo(ha):'el '+fmtLargo(de))+'.');
      bump(); return fin();
    }
    case 'sortear': {
      const d=fecha(P.fecha), prop=yo.id===C.Propietario;
      if(!prop&&d!==hoy()) throw new Error('El sorteo solo se puede hacer el mismo día de la guardia.');
      const f=motorServidor(C,ps).finalOf(d); const quienes=f?f.fin.filter(Boolean):[];
      if(!prop&&quienes.indexOf(yo.id)<0) throw new Error('Solo pueden sortear los que están de guardia ese día.');
      if(quienes.length<2) throw new Error('No hay guardia completa ese día.');
      if(leerSorteos()[d]) throw new Error('El sorteo de ese día ya está hecho.');
      const o=quienes.slice(); for(let i=o.length-1;i>0;i--){ const j=azar(i+1); const t=o[i]; o[i]=o[j]; o[j]=t; }
      anadir('Sorteos',[d,JSON.stringify(o),yo.id,ahora()]);
      registro(yo.id,'Sorteo de turnos',yo.nombre+' sortea los turnos de la guardia del '+fmtCorto(d)+': '+o.map(function(id,i){return (i+1)+'º '+nom(ps,id);}).join(', '),d);
      bump(); return fin();
    }
    case 'cubrirAusencia': {
      soloMaster('coberturas'); const d=fecha(P.fecha), aus=existe(P.ausente), cub=existe(P.cubre); if(motorServidor(C,ps).sistemaDe(d).ciclo) throw new Error('Con el turno americano no hay imaginaria. Usa «Editar este día» para poner a quien cubre.');
      const motivo=String(P.motivo||'').trim().slice(0,300); if(!motivo) throw new Error('Escribe el motivo de la ausencia.');
      if(leerBloqueos()[d.slice(0,7)]) throw new Error('Ese mes está bloqueado y no se puede reordenar. Desbloquéalo primero o cambia el día a mano.');
      const m=motorServidor(C,ps), f=m.finalOf(d);
      if(!f||f.fin.indexOf(aus)<0) throw new Error(nom(ps,aus)+' no está de guardia el '+fmtCorto(d)+'.');
      if(f.fin.indexOf(cub)>=0) throw new Error(nom(ps,cub)+' ya está de guardia ese día.');
      if(!enCuadrante(ps).some(function(x){return x.id===cub;})) throw new Error(nom(ps,cub)+' no está en el cuadrante.');
      if(leerCob().some(function(c){return c.fecha===d&&(c.ausente===aus||c.cubre===cub);})) throw new Error('Ya hay una cobertura registrada para esa persona ese día.');
      sinAusencia(C,ps,[[cub,d]]); sinChoque(C,ps,cub,d,f.fin.indexOf(aus));
      const id=nuevoId('a'); anadir('Coberturas',[id,d,aus,cub,motivo,yo.id,ahora()]);
      registro(yo.id,'Cobertura de imaginaria',nom(ps,cub)+' entra a cubrir a '+nom(ps,aus)+' el '+fmtCorto(d)+' (registrado por '+yo.nombre+'). Motivo: '+motivo+'. No hace su siguiente guardia y el cuadrante se reordena.',d,id);
      avisar(cub,'Cubres la guardia del '+fmtCorto(d),'Consta que entras de imaginaria a cubrir a '+nom(ps,aus)+' en la guardia del '+fmtLargo(d)+'. Ya no haces tu siguiente guardia; el cuadrante se ha reordenado, revisa tus próximas guardias.\n\nMotivo: '+motivo);
      avisar(aus,'Ausencia en tu guardia del '+fmtCorto(d),'Consta que no haces la guardia del '+fmtLargo(d)+'; te cubre '+nom(ps,cub)+'. El cuadrante se ha reordenado, revisa tus próximas guardias.\n\nMotivo: '+motivo);
      bump(); return fin();
    }
    case 'quitarCobertura': {
      soloMaster('coberturas'); const c=leerCob().find(function(x){return x.id===P.id;}); if(!c) return fin();
      if(leerBloqueos()[c.fecha.slice(0,7)]) throw new Error('Ese mes está bloqueado. Desbloquéalo primero.');
      borrarFila('Coberturas',c._row);
      registro(yo.id,'Cobertura de imaginaria',yo.nombre+' deshace la cobertura del '+fmtCorto(c.fecha)+' ('+nom(ps,c.cubre)+' por '+nom(ps,c.ausente)+'). El cuadrante vuelve a como estaba.',c.fecha,c.id);
      bump(); return fin();
    }
    case 'delInc': {
      soloMaster('incidencias'); const i=leerInc().find(function(x){return x.id===P.id;});
      if(i){ borrarFila('Incidencias',i._row); registro(yo.id,'Incidencia quitada',yo.nombre+' quita '+descInc(i)+' de '+nom(ps,i.miembroId)+' ('+rango(i)+')',i.desde,i.id); bump(); }
      return fin();
    }

    // ----- edición manual y ajustes -----
    case 'setEd': {
      soloMaster('editar'); const d=fecha(P.fecha); const sis=motorServidor(C,ps).sistemaDe(d), ms=Array.from({length:sis.franjas.length*sis.porTurno},function(_,i){return i;}).map(function(i){ const x=(P.miembros||[])[i]; return x?existe(x):''; });
      const ids=ms.filter(String); if(new Set(ids).size!==ids.length) throw new Error('Hay una persona repetida en el mismo día.');
      const motivo=String(P.motivo||'').trim().slice(0,300); if(!motivo) throw new Error('Escribe el motivo del cambio y por qué.');
      const antes=(function(){ const f=motorServidor(C,ps).finalOf(d); return f?f.fin.filter(Boolean):[]; })();
      const e=leerEd()[d]; ms.forEach(function(x,i){ if(x&&antes.indexOf(x)<0){ sinAusencia(C,ps,[[x,d]]); sinChoque(C,ps,x,d,i); } });
      const row=[d,JSON.stringify(ms),yo.id,ahora(),motivo];
      if(e) escribir('Ediciones',e._row,row); else anadir('Ediciones',row);
      registro(yo.id,'Día editado',yo.nombre+' edita a mano el '+fmtCorto(d)+': '+ms.map(function(x){return x?nom(ps,x):sis.ciclo?'':'por cubrir';}).filter(Boolean).join(', ')+'. Motivo: '+motivo,d);
      const ahoraF=(function(){ const f=motorServidor(C,ps).finalOf(d); return f?f.fin.filter(Boolean):[]; })();
      ahoraF.forEach(function(id){ if(antes.indexOf(id)<0) avisar(id,'Te han puesto de guardia el '+fmtCorto(d),yo.nombre+' (Master) te ha puesto de guardia el '+fmtLargo(d)+'.\n\nMotivo: '+motivo); });
      antes.forEach(function(id){ if(ahoraF.indexOf(id)<0) avisar(id,'Te han quitado la guardia del '+fmtCorto(d),yo.nombre+' (Master) te ha quitado de la guardia del '+fmtLargo(d)+'.\n\nMotivo: '+motivo); });
      bump(); return fin();
    }
    case 'delEd': {
      soloMaster('editar'); const e=leerEd()[fecha(P.fecha)];
      if(e){ const motivo=String(P.motivo||'').trim().slice(0,300);
        const antes=(function(){ const f=motorServidor(C,ps).finalOf(P.fecha); return f?f.fin.filter(Boolean):[]; })();
        borrarFila('Ediciones',e._row); registro(yo.id,'Día editado',yo.nombre+' devuelve el '+fmtCorto(P.fecha)+' al automático'+(motivo?'. Motivo: '+motivo:''),P.fecha);
        const ahoraF=(function(){ const f=motorServidor(C,ps).finalOf(P.fecha); return f?f.fin.filter(Boolean):[]; })();
        ahoraF.forEach(function(id){ if(antes.indexOf(id)<0) avisar(id,'Te han puesto de guardia el '+fmtCorto(P.fecha),yo.nombre+' (Master) ha devuelto el '+fmtLargo(P.fecha)+' al cuadrante automático y te toca guardia ese día.'+(motivo?'\n\nMotivo: '+motivo:'')); });
        antes.forEach(function(id){ if(ahoraF.indexOf(id)<0) avisar(id,'Te han quitado la guardia del '+fmtCorto(P.fecha),yo.nombre+' (Master) ha devuelto el '+fmtLargo(P.fecha)+' al cuadrante automático y ya no tienes guardia ese día.'+(motivo?'\n\nMotivo: '+motivo:'')); });
        bump(); }
      return fin();
    }
    case 'setConfig': {
      soloMaster(); if(P.nucleo) soloMaster('nucleo'); if(P.ancla||P.horaInicio||P.navidad||P.festivos||!P.nucleo) soloMaster('ajustes'); const cambios=[];
      if(P.ancla){ fecha(P.ancla.fecha,'inicio'); existe(P.ancla.miembroId); setCfg('AnclaFecha',P.ancla.fecha); setCfg('AnclaId',P.ancla.miembroId); cambios.push('inicio el '+fmtCorto(P.ancla.fecha)+' con '+nom(ps,P.ancla.miembroId)); }
      if(P.horaInicio&&/^\d{2}:\d{2}$/.test(P.horaInicio)&&P.horaInicio!==C.HoraInicio){ ponerSistema({inicio:P.horaInicio},hoy()); cambios.push('entrada a las '+P.horaInicio); }
      if(P.navidad&&typeof P.navidad==='object'){ const nv={}; Object.keys(P.navidad).forEach(function(k){ if(/^\d{4}$/.test(k)&&P.navidad[k]) nv[k]=fecha(P.navidad[k],'Navidad'); }); setCfg('Navidad',JSON.stringify(nv)); cambios.push('fechas de Navidad'); }
      if(P.nucleo){ const de=fecha(P.nucleo.desde,'inicio del núcleo'), ha=fecha(P.nucleo.hasta,'fin del núcleo'); if(ha<de) throw new Error('La fecha final del núcleo es anterior a la inicial.');
        setCfg('Nucleo',JSON.stringify({desde:de,hasta:ha,n:4,activo:P.nucleo.activo!==false})); asegurarNucleoFijo(); cambios.push('núcleo de reacción '+(P.nucleo.activo===false?'desactivado':'del '+fmtCorto(de)+' al '+fmtCorto(ha))); }
      if(Array.isArray(P.festivos)){ const l=P.festivos.map(function(x){return fecha(x,'festivo');}).filter(function(x,i,a){return a.indexOf(x)===i;}).sort(); setCfg('Festivos',JSON.stringify(l)); cambios.push('festivos ('+l.length+')'); }
      registro(yo.id,'Ajustes',yo.nombre+' cambia: '+cambios.join(', '),''); bump(); return fin();
    }

    // ----- personas -----
    case 'addPersona': {
      soloMaster('integrantes'); const ex=P.existente&&(H.unidad||[]).find(function(x){return x.id===P.existente;}), nm=ex?ex.nombre:String(P.nombre||'').trim().slice(0,80); if(!nm) throw new Error('Escribe un nombre.');
      const vis=P.tipo==='visor', desdeTxt=P.enCuadrante&&!vis?cortarOrden(P.desde,ps,C,yo):'', ord=P.enCuadrante&&!vis?enCuadrante(ps).reduce(function(m,x){return Math.max(m,x.orden);},0)+1:null;
      if(P.existente){ soloProp(); if(!(H.unidad||[]).some(function(x){return x.id===P.existente;})) throw new Error('Persona no válida.'); const ya=ps.find(function(x){return x.id===P.existente;}); if(ya&&ya.orden!=null) throw new Error('Ya está en este cuadrante.'); if(ya){ ya.orden=ord; if(vis) ya.visor=true; escribir('Personas',ya._row,filaPersona(ya)); } else { const u=H.unidad.find(function(x){return x.id===P.existente;}); anadir('Personas',filaPersona({id:u.id,nombre:u.nombre,pin:'',orden:ord,master:false,visor:vis,email:u.email,telefono:u.telefono,visible:u.visible})); } registro(yo.id,'Integrantes',yo.nombre+' añade a '+nm+desdeTxt,''); bump(); return fin(); }
      const p={id:nuevoId('p'),nombre:nm,pin:pinAleatorio(),orden:ord,master:false,visor:vis,email:''};
      anadir('Personas',filaPersona(p));
      registro(yo.id,'Integrantes',yo.nombre+' añade a '+nm+(vis?' como visor (solo ve el cuadrante)':P.enCuadrante?' al cuadrante'+desdeTxt:' (fuera del cuadrante)'),'');
      bump(); return fin({pin:p.pin,id:p.id});
    }
    case 'updPersona': {
      soloMaster('integrantes'); const p=ps.find(function(x){return x.id===P.id;}); if(!p) throw new Error('Integrante no válido.');
      const nm=String(P.nombre||'').trim().slice(0,80); if(!nm) throw new Error('Escribe un nombre.');
      const antes=p.nombre; p.nombre=nm; escribir('Personas',p._row,filaPersona(p));
      registro(yo.id,'Integrantes',yo.nombre+' renombra a '+antes+' como '+nm,''); bump(); return fin();
    }
    case 'moverPersona': {
      soloMaster('integrantes'); const desdeTxt=cortarOrden(P.desde,ps,C,yo); const l=enCuadrante(ps); const i=l.findIndex(function(x){return x.id===P.id;}); const j=i+(P.dir<0?-1:1);
      if(i<0||j<0||j>=l.length) return fin();
      const t=l[i]; l[i]=l[j]; l[j]=t;
      l.forEach(function(p,k){ if(p.orden!==k+1){ p.orden=k+1; escribir('Personas',p._row,filaPersona(p)); } });
      registro(yo.id,'Integrantes',yo.nombre+' mueve a '+t.nombre+' al puesto '+(j+1)+' del orden'+desdeTxt,''); bump(); return fin();
    }
    case 'colocarPersona': {
      soloMaster('integrantes'); const desdeTxt=cortarOrden(P.desde,ps,C,yo); const l=enCuadrante(ps); const i=l.findIndex(function(x){return x.id===P.id;}); if(i<0) throw new Error('Esa persona no está en el cuadrante.');
      const j=Math.max(0,Math.min(l.length-1,(parseInt(P.pos,10)||1)-1)); if(i===j) return fin();
      const t=l.splice(i,1)[0]; l.splice(j,0,t);
      l.forEach(function(p,k){ if(p.orden!==k+1){ p.orden=k+1; escribir('Personas',p._row,filaPersona(p)); } });
      registro(yo.id,'Integrantes',yo.nombre+' coloca a '+t.nombre+' en el puesto '+(j+1)+' del orden (antes '+(i+1)+')'+desdeTxt,''); bump(); return fin();
    }
    case 'delPersona': {
      soloMaster('integrantes'); const p=ps.find(function(x){return x.id===P.id;}); if(!p) return fin();
      if(p.id===C.Propietario) throw new Error('No se puede eliminar al propietario de la app.');
      const l0=enCuadrante(ps), i0=l0.findIndex(function(x){return x.id===p.id;});
      const desdeTxt=i0>=0?cortarOrden(P.desde,ps,C,yo):'';
      // si sale en un orden anterior guardado, se queda fuera del cuadrante (sin borrarla) para que los días pasados sigan con su nombre
      const enHist=leerOrdenHist().some(function(t){return t.orden.indexOf(p.id)>=0;});
      if(enHist){ p.orden=null; escribir('Personas',p._row,filaPersona(p)); const l=enCuadrante(personas()); l.forEach(function(x,k){ if(x.orden!==k+1){ x.orden=k+1; escribir('Personas',x._row,filaPersona(x)); } });
        registro(yo.id,'Integrantes',yo.nombre+' quita a '+p.nombre+' del cuadrante'+desdeTxt+'. Queda en la lista fuera del cuadrante porque aparece en días anteriores.',''); bump(); return fin(); }
      borrarFila('Personas',p._row);
      if(C.AnclaId===p.id){ const l=l0.filter(function(x){return x.id!==p.id;}); if(l.length) setCfg('AnclaId',l[Math.max(0,i0)%l.length].id); }
      registro(yo.id,'Integrantes',yo.nombre+' elimina a '+p.nombre,''); bump(); return fin();
    }
    case 'quitarCorteOrden': {
      soloMaster('integrantes'); const t=leerOrdenHist().find(function(x){return x.hasta===P.hasta;}); if(!t) return fin();
      borrarFila('OrdenHist',t._row);
      registro(yo.id,'Integrantes',yo.nombre+' quita el cambio de orden del '+fmtCorto(crearMotor({}).D.add(t.hasta,1))+': esos días pasan a usar el orden siguiente.',''); bump(); return fin();
    }
    case 'resetPin': {
      soloMaster('integrantes'); const p=ps.find(function(x){return x.id===P.id;}); if(!p) throw new Error('Integrante no válido.');
      if(p.id===C.Propietario&&yo.id!==C.Propietario) throw new Error('Solo el propietario puede cambiar su propio PIN.');
      if(yo.id!==C.Propietario&&(p.master||(H.protegidas||[]).indexOf(p.id)>=0)) throw new Error('A esta persona solo le puede dar un PIN nuevo el propietario, porque es Master o está en otro cuadrante.');
      p.pin=pinAleatorio(); escribir('Personas',p._row,filaPersona(p));
      registro(yo.id,'PIN',yo.nombre+' genera un PIN nuevo para '+p.nombre,'');
      return fin({pin:p.pin,id:p.id});
    }
    case 'setMaster': {
      soloProp(); const p=ps.find(function(x){return x.id===P.id;}); if(!p) throw new Error('Integrante no válido.');
      if(p.id===C.Propietario) return fin();
      p.master=!!P.master; escribir('Personas',p._row,filaPersona(p));
      registro(yo.id,'Masters',(P.master?'Nuevo Master: ':'Deja de ser Master: ')+p.nombre,''); bump(); return fin();
    }

    case 'setPermisos': {
      soloProp(); const p=ps.find(function(x){return x.id===P.id;}); if(!p) throw new Error('Integrante no válido.');
      if(p.id===C.Propietario) return fin();
      const q=(P.quitados||[]).filter(function(k){return OPCIONES_MASTER[k];});
      const antes=p.quitados||[]; p.quitados=q; escribir('Personas',p._row,filaPersona(p));
      const on=antes.filter(function(k){return q.indexOf(k)<0;}), off=q.filter(function(k){return antes.indexOf(k)<0;});
      registro(yo.id,'Masters',yo.nombre+' cambia las opciones de '+p.nombre+(on.length?'. Activa: '+on.map(function(k){return OPCIONES_MASTER[k].toLowerCase();}).join(', '):'')+(off.length?'. Desactiva: '+off.map(function(k){return OPCIONES_MASTER[k].toLowerCase();}).join(', '):''),'');
      bump(); return fin();
    }
    case 'bloquearMes': case 'desbloquearMes': {
      soloMaster('bloquear'); const mes=String(P.mes||''); if(!/^\d{4}-\d{2}$/.test(mes)) throw new Error('Mes no válido.');
      const b=leerBloqueos(), nombreMes=fmtMes(mes);
      if(a==='desbloquearMes'){ if(b[mes]){ borrarFila('Bloqueos',b[mes]._row); registro(yo.id,'Mes desbloqueado',yo.nombre+' desbloquea '+nombreMes+': vuelve a calcularse con la lista actual.',''); bump(); } return fin(); }
      if(b[mes]) return fin();
      const foto=motorServidor(C,ps).fotoMes(mes); if(!foto) throw new Error('Ese mes no tiene cuadrante.');
      anadir('Bloqueos',[mes,JSON.stringify(foto),yo.id,ahora()]);
      registro(yo.id,'Mes bloqueado',yo.nombre+' bloquea '+nombreMes+': aunque cambie la lista de integrantes, ese mes no se mueve.',''); bump(); return fin();
    }

  }
  throw new Error('Acción desconocida.');
}

export const usar=(h,f)=>{ const antes=H; H=h; try{ return f(); } finally{ H=antes; } };
export {elServ,partesDe,esParte,accionAut,estado,mantener,personas,cfg,motorServidor,leerCam,leerInc,nom,fmtCorto,fmtLargo,txtTipo,descInc,rango,registro,avisar,opcionesDe,puedeMaster,COLS,setCfg,cortarOrden,filaPersona,escribir,leer,enCuadrante,etiquetaInc};
