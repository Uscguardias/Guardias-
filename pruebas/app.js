'use strict';
// ===== INTÉRPRETE DE ÓRDENES (sin IA) =====
// interpretar(texto, ctx) → [{linea, acciones:[{accion, payload, desc}], error}]
// ctx: {personas:[{id,nombre,orden}], hoy:'YYYY-MM-DD', motor, inc:[...]}
function crearInterprete(ctx){
  const D=ctx.motor.D;
  const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[.,;:()"'¿?¡!]/g,' ').replace(/\s+/g,' ').trim();
  const RANGOS=new Set(['cabo','cbo','cb','sdo','soldado','sgto','sargento','cabo1','cabo1o','sdo1','brigada','teniente','tte']);
  const STOP=new Set(['de','del','la','las','los','el','y','a','al','e','j','fco']);
  const MESES={enero:1,ene:1,febrero:2,feb:2,marzo:3,mar:3,abril:4,abr:4,mayo:5,may:5,junio:6,jun:6,julio:7,jul:7,agosto:8,ago:8,septiembre:9,setiembre:9,sep:9,sept:9,octubre:10,oct:10,noviembre:11,nov:11,diciembre:12,dic:12};
  const DSEM={domingo:0,lunes:1,martes:2,miercoles:3,jueves:4,viernes:5,sabado:6};
  const RESERV=new Set(['paternidad','maternidad','boda','bodas','excedencia','excedencias','examen','examenes','vacaciones','vacas','vacacion','baja','permiso','permisos','curso','cursos','presente','presentes','tiro','tiros','guardia','guardias','guarda','guardas','cambia','cambiar','cambiale','intercambia','intercambiar','permuta','permutar','pon','ponle','poner','ponles','mete','anota','registra','añade','anade','quita','quitale','quitar','borra','elimina','anula','dia','dias','hasta','desde','con','por','en','lugar','vez','sustituye','sustituir','cede','da','su','sus','ambos','inclusive','incluidos','incluido','hoy','manana','pasado','que','viene','proximo','semana','mes','otro','otra','entra','entrar','sale','imaginaria','servicio','ese','esa','le','les','al','unas','unos','las','los','tiene','tendra','esta','estara','todo','toda']
    .concat(Object.keys(MESES)).concat(Object.keys(DSEM)).concat(['lun','mie','jue','vie','sab','dom']));
  const tokNombre=nm=>norm(nm).split(' ').filter(t=>t&&!RANGOS.has(t));
  const personas=ctx.personas.map(p=>({id:p.id,nombre:p.nombre,orden:p.orden,toks:tokNombre(p.nombre)}));
  const nombre=id=>{ const p=personas.find(x=>x.id===id); return p?p.nombre:'(?)'; };
  const fmt=d=>{ const m=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic']; return (+d.slice(8))+' '+m[+d.slice(5,7)-1]; };
  const fmtL=d=>{ const s=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'], m=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre']; return s[D.dow(d)]+' '+(+d.slice(8))+' de '+m[+d.slice(5,7)-1]; };

  // --- personas mencionadas ---
  function encaja(seq,p){ return seq.every(t=>STOP.has(t)?p.toks.indexOf(t)>=0:p.toks.some(pt=>pt===t||(t.length>=3&&pt.indexOf(t)===0))); }
  function buscarPersonas(t){
    const toks=t.split(' '), out=[]; let i=0;
    while(i<toks.length){
      const t0=toks[i];
      if(STOP.has(t0)||RANGOS.has(t0)||RESERV.has(t0)||/\d/.test(t0)||t0.length<3){ i++; continue; }
      let best=null;
      for(let L=Math.min(5,toks.length-i);L>=1;L--){
        const seq=toks.slice(i,i+L);
        if(seq.some(x=>RESERV.has(x)||/\d/.test(x)||RANGOS.has(x))) continue;
        if(STOP.has(seq[seq.length-1])) continue;
        const c=personas.filter(p=>encaja(seq,p));
        if(c.length){ best={L,c}; break; }
      }
      if(best){
        let c=best.c;
        if(c.length>1){ // prioriza coincidencia exacta de palabras completas
          const seq=toks.slice(i,i+best.L).filter(x=>!STOP.has(x));
          const ex=c.filter(p=>seq.every(x=>p.toks.indexOf(x)>=0)); if(ex.length) c=ex;
        }
        out.push({pos:i,texto:toks.slice(i,i+best.L).join(' '),cand:c}); i+=best.L;
      } else i++;
    }
    return out;
  }
  // --- fechas ---
  function hacerFecha(dd,mm,yy){
    if(!(dd>=1&&dd<=31&&mm>=1&&mm<=12)) return null;
    let y=yy?(yy<100?2000+yy:yy):+ctx.hoy.slice(0,4);
    const mk=y=>`${y}-${String(mm).padStart(2,'0')}-${String(dd).padStart(2,'0')}`;
    let s=mk(y); if(!yy&&s<D.add(ctx.hoy,-60)) s=mk(y+1);
    if(dd>D.dim(+s.slice(0,4),mm)) return null;
    return s;
  }
  function buscarFechas(t){
    const res=[], usado=new Array(t.length).fill(false);
    const marca=(m,obj)=>{ for(let k=m.index;k<m.index+m[0].length;k++){ if(usado[k]) return; } for(let k=m.index;k<m.index+m[0].length;k++) usado[k]=true; res.push(Object.assign({pos:m.index},obj)); };
    let m, re;
    re=/\b(\d{1,2})\s*[\/\-]\s*(\d{1,2})(?:\s*[\/\-]\s*(\d{2,4}))?\b/g; while((m=re.exec(t))) marca(m,{d:+m[1],m:+m[2],y:m[3]?+m[3]:null});
    re=/\b(\d{1,2})\s+(?:de\s+)?(enero|ene|febrero|feb|marzo|mar|abril|abr|mayo|may|junio|jun|julio|jul|agosto|ago|septiembre|setiembre|sept|sep|octubre|oct|noviembre|nov|diciembre|dic)\b(?:\s+(?:de\s+|del\s+)?(\d{4}))?/g; while((m=re.exec(t))) marca(m,{d:+m[1],m:MESES[m[2]],y:m[3]?+m[3]:null});
    re=/\bpasado manana\b/g; while((m=re.exec(t))) marca(m,{abs:D.add(ctx.hoy,2)});
    re=/\bmanana\b/g; while((m=re.exec(t))) marca(m,{abs:D.add(ctx.hoy,1)});
    re=/\bhoy\b/g; while((m=re.exec(t))) marca(m,{abs:ctx.hoy});
    re=/\b(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b(\s+que viene|\s+proximo)?/g; while((m=re.exec(t))){ const w=DSEM[m[1]]; let k=(w-D.dow(ctx.hoy)+7)%7; if(k===0) k=7; marca(m,{abs:D.add(ctx.hoy,k)}); }
    re=/\b(\d{1,2})\b/g; while((m=re.exec(t))) marca(m,{d:+m[1],m:null,y:null});
    res.sort((a,b)=>a.pos-b.pos);
    // días sueltos: toman el mes de la siguiente fecha con mes, o de la anterior, o el mes en curso
    res.forEach((f,i)=>{
      if(f.abs||f.m) return;
      const sig=res.slice(i+1).find(x=>x.m), ant=res.slice(0,i).reverse().find(x=>x.m);
      if(sig){ f.m=sig.m; f.y=sig.y; } else if(ant){ f.m=ant.m; f.y=ant.y; }
      else { const hd=+ctx.hoy.slice(8), hm=+ctx.hoy.slice(5,7); f.m=f.d>=hd?hm:(hm%12)+1; if(f.d<hd&&hm===12) f.y=+ctx.hoy.slice(0,4)+1; }
    });
    return res.map(f=>({pos:f.pos,fecha:f.abs||hacerFecha(f.d,f.m,f.y),raw:f})).filter(f=>{ if(!f.fecha) f.invalida=true; return true; });
  }
  // Devuelve {tipo, subtipo} o null. Paternidad, maternidad, boda, excedencia, curso y examen son tipos de permiso.
  const SUBS={paternidad:/\bpaternidad\b/,maternidad:/\bmaternidad\b/,boda:/\bbodas?\b/,excedencia:/\bexcedencias?\b/,curso:/\bcursos?\b/,examen:/\bexamen(es)?\b/};
  const tipoDe=t=>{
    for(const k in SUBS) if(SUBS[k].test(t)) return {tipo:'permiso',subtipo:k};
    if(/\b(vacaciones|vacas|vacacion)\b/.test(t)) return {tipo:'vacaciones',subtipo:''};
    if(/\bbaja\b/.test(t)) return {tipo:'baja',subtipo:''};
    if(/\bpermisos?\b/.test(t)) return {tipo:'permiso',subtipo:''};
    if(/\b(presentes?|tiros?)\b/.test(t)) return {tipo:'presente',subtipo:''};
    return null;
  };
  const nomT=ts=>etiquetaInc(ts).n.toLowerCase();
  function una(pm,quien){
    if(pm.cand.length===1) return pm.cand[0];
    throw new Error(`«${pm.texto}» puede ser ${pm.cand.slice(0,5).map(p=>p.nombre).join(', ')}${pm.cand.length>5?'…':''}. Escribe más del nombre${quien?' de '+quien:''}.`);
  }
  const nomInc2=i=>etiquetaInc(i).n.toLowerCase();
  const enDia=(id,d)=>{ const f=ctx.motor.finalOf(d); return !!(f&&f.fin.indexOf(id)>=0); };

  function linea(txt){
    const t=norm(txt).replace(/\bpon le\b/g,'ponle').replace(/\bquita le\b/g,'quitale').replace(/\bambos (inclusive|incluidos?)\b/g,' ').replace(/\b(inclusive|incluidos?)\b/g,' ').replace(/\s+/g,' ').trim();
    if(!t) return null;
    const ps=buscarPersonas(t), fs=buscarFechas(t);
    const malas=fs.filter(f=>!f.fecha); if(malas.length) throw new Error('Hay una fecha que no existe. Revisa los días y meses.');
    const fechas=fs.map(f=>f.fecha);
    const ts=tipoDe(t), tipo=ts&&ts.tipo;
    const quitar=/\b(quita|quitale|quitar|borra|elimina|anula|anular)\b/.test(t);
    const esCambio=/\b(cambia|cambiale|cambiar|intercambia|intercambiar|permuta|permutar)\b/.test(t)&&/\b(guardias?|guardas?)\b/.test(t);
    const esCede=/\b(cede|da|pasa|regala)\b.*\bguardia/.test(t);
    const esSust=/\b(en lugar de|en vez de|sustituye|sustituir|sustituya|por)\b/.test(t)&&/\b(pon|ponle|mete|entra|sustituye|sustituir)\b/.test(t);

    if(quitar&&tipo){
      if(ps.length!==1) throw new Error('Indica a quién quitarle '+nomT(ts)+'.');
      const p=una(ps[0]);
      let l=(ctx.inc||[]).filter(i=>i.miembroId===p.id&&i.tipo===tipo&&(!ts.subtipo||etiquetaInc(i).l===etiquetaInc(ts).l));
      if(fechas.length) l=l.filter(i=>fechas.some(f=>i.desde<=f&&f<=(i.hasta||i.desde)));
      else l=l.filter(i=>(i.hasta||i.desde)>=ctx.hoy);
      if(!l.length) throw new Error(`No encuentro ${nomT(ts)} de ${p.nombre}${fechas.length?' en esa fecha':' pendientes'}.`);
      return l.map(i=>({accion:'delInc',payload:{id:i.id},desc:`Quitar ${nomInc2(i)} de ${p.nombre}: ${i.hasta&&i.hasta!==i.desde?fmt(i.desde)+' – '+fmt(i.hasta):fmt(i.desde)}`}));
    }
    if(tipo&&!esCambio){
      if(!ps.length) throw new Error('No reconozco a la persona. Escribe su apellido tal como aparece en la lista.');
      if(ps.length>1&&tipo!=='presente') throw new Error('Pon una incidencia por línea: veo a más de una persona (solo el presente / tiro admite varios a la vez).');
      if(tipo==='presente'){
        const gente=ps.map(x=>una(x)); const vistos={}; const lista=gente.filter(x=>vistos[x.id]?false:(vistos[x.id]=true));
        lista.forEach(x=>{ if(x.orden==null) throw new Error(x.nombre+' no está en el cuadrante.'); });
        if(!fechas.length) throw new Error('Falta la fecha. Por ejemplo: «presente a Robles y Soler el 20/11».');
        if(fechas.length>2) throw new Error('Para un presente / tiro indica un día o un rango (del … al …).');
        let [de,ha]=fechas.length===2?fechas:[fechas[0],fechas[0]];
        if(ha<de) throw new Error('La fecha final es anterior a la inicial.');
        if(ctx.motor.conflictoPresente){ const e=[]; lista.forEach(x=>{ for(let d=de;d<=ha;d=D.add(d,1)){ const c=ctx.motor.conflictoPresente(x.id,d); if(c){ e.push(x.nombre+' '+c+' el '+fmt(d)); break; } } });
          if(e.length) throw new Error('No se puede poner presente / tiro: '+e.join('; ')+'.'); }
        const cuando=de===ha?fmtL(de):`del ${fmtL(de)} al ${fmtL(ha)}`;
        if(lista.length===1) return [{accion:'addInc',payload:{miembroId:lista[0].id,tipo,desde:de,hasta:ha,nota:'Por orden de chat'},desc:`Presente / tiro a ${lista[0].nombre}: ${cuando}`}];
        return [{accion:'addPresentes',payload:{ids:lista.map(x=>x.id),desde:de,hasta:ha,nota:'Por orden de chat'},desc:`Presente / tiro a ${lista.length} integrantes (${lista.map(x=>x.nombre).join(', ')}): ${cuando}`}];
      }
      const p=una(ps[0]);
      if(p.orden==null) throw new Error(p.nombre+' no está en el cuadrante.');
      if(!fechas.length) throw new Error('Falta la fecha. Por ejemplo: «del 3 al 16 de noviembre» o «el 20/11».');
      if(fechas.length>2) throw new Error('Para una incidencia indica un día o un rango (del … al …).');
      let [de,ha]=fechas.length===2?fechas:[fechas[0],fechas[0]];
      if(ha<de) throw new Error('La fecha final es anterior a la inicial.');
      const dias=Math.round((D.p(ha)-D.p(de))/864e5)+1;
      return [{accion:'addInc',payload:{miembroId:p.id,tipo,subtipo:ts.subtipo,desde:de,hasta:ha,nota:'Por orden de chat'},desc:`${etiquetaInc(ts).n} a ${p.nombre}: ${de===ha?fmtL(de):`del ${fmtL(de)} al ${fmtL(ha)} (${dias} días)`}${tipo==='vacaciones'?` · no hará guardia el ${fmt(D.add(de,-1))}`:''}`}];
    }
    if(esCambio||esCede){
      if(ps.length!==2) throw new Error(ps.length<2?'Necesito dos personas para un cambio de guardia.':'Veo más de dos personas; pon un cambio por línea.');
      const a=una(ps[0],'la primera persona'), b=una(ps[1],'la segunda persona');
      if(a.id===b.id) throw new Error('Las dos personas son la misma.');
      if(fechas.length===2){
        let [d1,d2]=fechas, x=a, y=b;
        if(!(enDia(x.id,d1)&&enDia(y.id,d2))&&enDia(x.id,d2)&&enDia(y.id,d1)) [d1,d2]=[d2,d1];
        if(!enDia(x.id,d1)) throw new Error(`${x.nombre} no está de guardia el ${fmt(d1)}.`);
        if(!enDia(y.id,d2)) throw new Error(`${y.nombre} no está de guardia el ${fmt(d2)}.`);
        if(enDia(y.id,d1)) throw new Error(`${y.nombre} ya está de guardia el ${fmt(d1)}.`);
        if(enDia(x.id,d2)) throw new Error(`${x.nombre} ya está de guardia el ${fmt(d2)}.`);
        return [{accion:'cambioMaster',payload:{de:x.id,a:y.id,fecha:d1,vuelta:d2},desc:`Cambio: ${y.nombre} hace la guardia del ${fmtL(d1)} y ${x.nombre} la del ${fmtL(d2)}. La imaginaria de cada uno pasa al día anterior de su nueva guardia.`}];
      }
      if(fechas.length===1){
        const d=fechas[0]; let x=a, y=b;
        if(!enDia(x.id,d)&&enDia(y.id,d)) [x,y]=[y,x];
        if(!enDia(x.id,d)) throw new Error(`Ninguno de los dos está de guardia el ${fmt(d)}.`);
        if(enDia(y.id,d)) throw new Error(`Los dos están ya de guardia el ${fmt(d)}.`);
        return [{accion:'cambioMaster',payload:{de:x.id,a:y.id,fecha:d,vuelta:null},desc:`${y.nombre} hace la guardia del ${fmtL(d)} en lugar de ${x.nombre}, sin devolución.`}];
      }
      throw new Error('Indica el día de cada guardia. Por ejemplo: «cambia la guardia de Soler del 1 nov con la de Campos del 5 nov».');
    }
    if(esSust){
      if(ps.length!==2) throw new Error('Para una sustitución necesito dos personas: quién entra y a quién sustituye.');
      if(fechas.length!==1) throw new Error('Indica el día de la sustitución.');
      const entra=una(ps[0],'quien entra'), sale=una(ps[1],'a quien sustituye'), d=fechas[0];
      const f=ctx.motor.finalOf(d); if(!f) throw new Error('Ese día es anterior al inicio del cuadrante.');
      if(f.fin.indexOf(sale.id)<0) throw new Error(`${sale.nombre} no está de guardia el ${fmt(d)}.`);
      if(f.fin.indexOf(entra.id)>=0) throw new Error(`${entra.nombre} ya está de guardia el ${fmt(d)}.`);
      return [{accion:'cambioMaster',payload:{de:sale.id,a:entra.id,fecha:d,vuelta:null},desc:`${entra.nombre} entra de guardia el ${fmtL(d)} en lugar de ${sale.nombre}.`}];
    }
    throw new Error('No entiendo la orden.');
  }
  return function interpretar(texto){
    return String(texto||'').split(/\n|;/).map(s=>s.trim()).filter(Boolean).map(l=>{
      try{ const acc=linea(l); return {linea:l,acciones:acc||[]}; }
      catch(e){ return {linea:l,acciones:[],error:e.message}; }
    });
  };
}
// ===== FIN DEL INTÉRPRETE =====

(function(){
const $=s=>document.querySelector(s);
const PRE=CONFIG.pruebas?'gp.':'gr.', ls={get(k){try{return localStorage.getItem(PRE+k)}catch(e){return null}},set(k,v){try{if(v==null||v==='')localStorage.removeItem(PRE+k);else localStorage.setItem(PRE+k,v)}catch(e){}}};
const pad2=n=>String(n).padStart(2,'0');
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const MESES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const MESC=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const DIAS=['dom','lun','mar','mié','jue','vie','sáb'];
const DIASL=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
const TIPOS={vacaciones:'Vacaciones',baja:'Baja',permiso:'Permiso',presente:'Presente / tiro (7–15 h)'};
const nomInc=i=>etiquetaInc(i).n;
const subSelect=(id)=>`<label class="f sub-perm" for="${id}">Tipo de permiso<select id="${id}"><option value="">Otro permiso</option>${Object.entries(PERMISOS).map(([k,v])=>`<option value="${k}">${v.n} (${v.l})</option>`).join('')}</select></label>`;
const maxS=(a,b)=>a>b?a:b;
const D=crearMotor({}).D;
// Con dos cifras en días y meses y todo escapado antes de pintarse
const UA=navigator.userAgent, movil=/iPhone|iPad|Android/.test(UA), instalada=matchMedia('(display-mode:standalone)').matches||navigator.standalone===true;
document.documentElement.dataset.so=/iPhone|iPad|Macintosh/.test(UA)?'ios':'and'; const ponTema=t=>{ document.documentElement.dataset.modo=t; ls.set('tema',t); }; ponTema(ls.get('tema')||'auto');
let E=null, MO={}, instalar=null;
const S={token:ls.get('tok')||'',q:ls.get('q')||'',data:null,motor:null,tab:'hoy',gs:null,cb:null,sem:'',solo:false,vac:false,mas:false,month:null,sheetDate:null,hoja:false,swCon:'',renaming:null,confirmDel:null,pinMostrado:null,showPast:false,
  clear:new Set(),busy:0,scrollToday:true,vista:['mes','cal','equipo'].includes(ls.get('vista'))?ls.get('vista'):'dias',fs:false,chat:[],firmas:{},recibidas:null,vistos:'',vistosPrev:'',topReg:'',abiertas:new Set(),li:false,quien:'',sin:false,L:{cod:ls.get('cod')||'',paso:'cod',lista:null,sel:null,pin:'',bus:'',err:''}};
// ---------- servidor ----------
async function api(accion,P){
  let r; try{ r=await fetch(CONFIG.api,{method:'POST',headers:Object.assign({'content-type':'application/json'},S.token?{authorization:'Bearer '+S.token}:{}),body:JSON.stringify(Object.assign({accion},P||{}))}); }
  catch(_){ throw Object.assign(new Error('No hay conexión con el servidor.'),{red:true}); }
  const j=await r.json().catch(()=>({error:'El servidor no ha respondido bien.'}));
  if(!r.ok||j.error){ if(r.status===401&&S.token) salirLocal(j.error); throw Object.assign(new Error(j.error||'Error del servidor.'),{estado:r.status}); } return j;
}
const call=(que,p)=>api('accion',{cuadrante:S.q,que,p:p||{}});
function busy(n){ S.busy=Math.max(0,S.busy+n); $('#car').hidden=!S.busy; }
async function refrescar(){ if(!S.token) return; busy(1); try{ const e=await api('estado'); S.sin=false; aplicar(e); }catch(e){ if(e.red){ S.sin=true; rerender(); } else if(S.token) toast(e.message); } finally{ busy(-1); } }
// Mientras se guarda, una capa evita tocar dos veces
function guardando(on){ S.mutando=Math.max(0,(S.mutando||0)+(on?1:-1)); const g=$('#guardando'); clearTimeout(S.tGuard); if(S.mutando){ g.hidden=false; S.tGuard=setTimeout(()=>g.classList.add('vis'),150); } else { g.classList.remove('vis'); g.hidden=true; } }
async function mutar(action,payload,ok){ busy(1); guardando(true); try{ const r=await call(action,payload); if(r.estado) aplicar(r.estado); if(ok) toast(ok); return r; } catch(e){ toast(e.message); throw e; } finally{ busy(-1); guardando(false); } }
// Funciones activadas en el cuadrante abierto y opciones de este Master
const fun=k=>!!(S.data&&S.data.funciones[k]!==false);
const OPF={ordenes:'ordenes',registro:'registro',exportar:'exportar',bloquear:'bloqueos'};
const op=k=>!!(S.data&&S.data.master&&(S.data.yo.opciones||[]).includes(k)&&(!OPF[k]||fun(OPF[k])));
const verGestion=()=>!!(S.data&&S.data.master);
const stDe=d=>({orden:d.personas.filter(p=>p.orden!=null).sort((a,b)=>a.orden-b.orden).map(p=>p.id),ordenHist:d.ordenHist||[],nucleo:d.config.nucleo||null,nucleoFijo:d.config.nucleoFijo||null,ancla:d.config.ancla,navidad:d.config.navidad,sistemas:d.config.sistemas,inc:d.inc,ed:d.ed,cambios:d.cambios,bloqueos:d.fotos||{},coberturas:d.coberturas||[],horizonte:D.add(d.hoy,200)});
const cu=()=>E.cuadrantes.find(c=>c.id===S.q), mo=c=>MO[c.id]||(MO[c.id]=crearMotor(stDe(c.d)));
function pegadas(m,id,x,d){ const a=(m.ocupacion(x,x)[id]||[])[0], b=(m.ocupacion(d,d)[id]||[])[0]; if(!a||!b) return false; const n=Math.max(1,m.sistemaDe(d).descanso); return a.ini<b.fin+n&&b.ini<a.fin+n; }
const notasDe=d=>fun('marcas')?S.motor.notasCambio(d,nombre):{};
const actsDe=(d,sec)=>E.actividades.filter(a=>a.fecha===d&&(sec===null||a.seccion===(sec||cu().seccion)));
function elegir(){ // prepara los datos del cuadrante abierto
  const c=cu()||E.cuadrantes.find(x=>x.integrante)||E.cuadrantes[0]; if(!c){ S.data=null; return; } S.q=c.id; const d=c.d; S.data=d; S.vistos=d.yo.visto||''; if(!S.vistosPrev) S.vistosPrev=S.vistos;
  S.orden=d.personas.filter(p=>p.orden!=null).sort((a,b)=>a.orden-b.orden); S.byId={}; d.personas.forEach(p=>S.byId[p.id]=p); S.motor=mo(c); d.reg=d.reg||[];
  // los cambios de orden se proponen desde mañana (o desde el último cambio), para no mover guardias pasadas
  if(S.ordQ!==c.id){ S.ordQ=c.id; const m=D.add(d.hoy,1), u=(d.ordenHist||[]).reduce((a,t)=>maxS(a,D.add(t.hasta,1)),m); S.ordDesde=u; }
}
function aplicar(e){
  E=e; MO={}; E.nombres=Object.assign({},E.nombres); E.cuadrantes.forEach(c=>c.d.personas.forEach(p=>{ E.nombres[p.id]=p.nombre; })); const antes=S.topReg; elegir(); if(!S.month) S.month=e.hoy.slice(0,7);
  try{ ls.set('estado',JSON.stringify(e)); }catch(_){}
  if(S.irA&&S.data){ S.tab=S.irA; S.irA=''; } pushMirar();
  if(S.data){ const mine=S.data.reg.filter(r=>r.autor!==S.data.yo.id); S.topReg=mine.length?S.q+mine[0].t:''; if(S.data.master&&antes&&antes.startsWith(S.q)&&S.topReg>antes&&!(S.tab==='gestion'&&S.gs==='reg')) toast('Nuevo en el registro: '+mine[0].texto);
    const rec=E.cuadrantes.reduce((n,c)=>n+c.d.cambios.filter(x=>x.estado==='pendiente'&&x.a===e.yo.id).length,0); if(S.recibidas!=null&&rec>S.recibidas) toast('Tienes una solicitud de cambio. Mírala en Solicitudes.'); S.recibidas=rec; }
  rerender();
}
// ---------- entrada ----------
function salirLocal(m){ S.token=''; E=null; S.data=null; ['tok','estado','q','tab'].forEach(k=>ls.set(k,null)); Object.assign(S,{sheetDate:null,hoja:false,q:'',tab:'cuadrante',quien:'',firmas:{},recibidas:null}); Object.assign(S.L,{paso:'cod',lista:null,sel:null,pin:'',bus:'',err:m||''}); if(S.L.cod) codigo(); rerender(); }
async function codigo(){ busy(1); try{ const r=await api('nombres',{codigo:S.L.cod}); S.L.lista=r.personas; S.L.paso='nom'; S.L.err=''; ls.set('cod',S.L.cod); }catch(e){ S.L.err=e.message; S.L.paso='cod'; } finally{ busy(-1); rerender(); } }
async function entrar(){ busy(1); try{ const r=await api('login',{codigo:S.L.cod,id:S.L.sel,pin:S.L.pin}); S.token=r.token; ls.set('tok',r.token); S.L.pin=''; S.L.err=''; S.scrollToday=true; await refrescar(); }catch(e){ S.L.pin=''; S.L.err=e.message; } finally{ busy(-1); rerender(); } }
function viewEntrada(){
  const l=S.L, err=`<p class="er" role="alert">${esc(l.err)}</p>`; let h='<div class="ent"><img src="icons/192.png" alt="">'+(CONFIG.pruebas?'<p><span class="rol pr">Entorno de pruebas</span></p>':'');
  if(l.paso==='cod') h+=`<h1>Guardias</h1><p class="mu">Escribe el código de tu unidad. Solo hace falta una vez en este dispositivo.</p><form data-f="cod"><label for="cod">Código de unidad<input id="cod" autocomplete="off" autocapitalize="characters" required></label>${err}<button class="bt p">Continuar</button></form>`;
  else if(l.paso==='nom'){ const b=sinTilde(l.bus), f=l.lista.filter(p=>sinTilde(p.nombre).includes(b)); h+=`<h1>¿Quién eres?</h1>${err}<label for="bus">Buscar<input id="bus" autocomplete="off" placeholder="Nombre o apellido"></label><div class="lp">${f.map(p=>`<button data-act="l-soy" data-arg="${esc(p.id)}">${esc(p.nombre)}</button>`).join('')||'<p class="mu">Ningún nombre coincide.</p>'}</div><button class="bt" data-act="l-otro" style="margin-top:16px">Usar otro código</button>`; }
  else h+=`<h1>${esc((l.lista.find(p=>p.id===l.sel)||{}).nombre)}</h1><p class="mu">Escribe tu PIN de 6 cifras.</p><div class="pts" role="img" aria-label="${l.pin.length} de 6 cifras">${[0,1,2,3,4,5].map(i=>`<i class="${i<l.pin.length?'s':''}"></i>`).join('')}</div>${err}<div class="tec">${[1,2,3,4,5,6,7,8,9].map(n=>`<button data-act="l-n" data-arg="${n}">${n}</button>`).join('')}<button class="v" data-act="l-atras" aria-label="Volver">‹</button><button data-act="l-n" data-arg="0">0</button><button class="v" data-act="l-borra" aria-label="Borrar">⌫</button></div><p class="mu sm" style="text-align:center">¿No lo recuerdas? Pide a un Master uno nuevo.</p>`;
  return h+'</div>';
}
// Guarda o comparte un archivo: en el móvil abre el menú de compartir
const b64=t=>Uint8Array.from(atob(t),c=>c.charCodeAt(0));
async function guardar(nombre,datos,tipo){ const f=new File([datos],nombre,{type:tipo}); if(movil&&navigator.canShare&&navigator.canShare({files:[f]})){ try{ await navigator.share({files:[f]}); return; }catch(e){ if(e.name==='AbortError') return; } } const u=URL.createObjectURL(f), a=document.createElement('a'); a.href=u; a.download=nombre; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(u),60000); }
const nombre=id=>S.byId&&S.byId[id]?S.byId[id].nombre:(E&&E.nombres[id])||'(otra persona)';
const fmt=d=>`${+d.slice(8)} ${MESC[+d.slice(5,7)-1]}`;
const fmtLong=d=>`${DIASL[D.dow(d)]} ${+d.slice(8)} de ${MESES[+d.slice(5,7)-1]} de ${d.slice(0,4)}`;
const tipoLabel=t=>t==='nav1'?'Navidad · semana de Nochebuena':t==='nav2'?'Navidad · semana de Nochevieja':'Cuadrante corrido';
const yoId=()=>S.data&&S.data.yo.id;
const enCuad=id=>!!(S.orden&&S.orden.some(p=>p.id===id));
const dia=d=>S.motor.dia(d);
const val=id=>{const e=document.getElementById(id); return e?e.value:'';};
const avisos=()=>S.data?S.data.reg.filter(r=>r.autor!==S.data.yo.id):[];
const noLeidos=()=>avisos().filter(e=>e.t>(S.vistos||'')).length;
function marcarVistos(){ const a=avisos(); if(a.length&&a[0].t>(S.vistos||'')){ S.vistos=a[0].t; S.data.yo.visto=S.vistos; call('visto',{t:S.vistos}).catch(()=>{}); } }
let nf=0; function notaFlotante(t){ const el=$('#nota'); el.textContent=t; el.hidden=false; clearTimeout(nf); nf=setTimeout(()=>el.hidden=true,6000); }
let tt=0; function toast(m){ const t=$('#toast'); t.textContent=m; t.hidden=false; clearTimeout(tt); tt=setTimeout(()=>t.hidden=true,3500); }
function swaps(){ return S.data.cambios.filter(c=>!c.anulado&&c.estado==='firmado'); }
const pendientesInc=()=>S.data.inc.filter(i=>i.estado==='pendiente');
const recibidas=()=>S.data.cambios.filter(c=>c.estado==='pendiente'&&c.a===yoId()&&!(c.grupo&&c.tipo!=='guardia'&&(S.data.cambios.find(x=>x.id===c.grupo)||{}).a===c.a));

// ---------- pintado ----------
function paint(el,html){
  const keep={};
  el.querySelectorAll('input[id],select[id],textarea[id]').forEach(i=>{ if(!S.clear.has(i.id)&&i.type!=='password') keep[i.id]=i.value; });
  const act=document.activeElement, fid=act&&el.contains(act)&&act.id?act.id:null;
  el.innerHTML=html;
  for(const id in keep){ const i=document.getElementById(id); if(!i||i.hasAttribute('data-fresh')) continue;
    if(i.tagName==='SELECT'){ if([...i.options].some(o=>o.value===keep[id])) i.value=keep[id]; } else i.value=keep[id]; }
  if(fid){ const f=document.getElementById(fid); if(f) try{ f.focus({preventScroll:true}); }catch(e){} }
}
let raf=0; function rerender(){ if(trazo){ setTimeout(rerender,400); return; } if(!raf) raf=requestAnimationFrame(render); }
const ICO={hoy:'<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',x:'<path d="M6 6l12 12M18 6L6 18"/>',izq:'<path d="M15 5l-7 7 7 7"/>',der:'<path d="M9 5l7 7-7 7"/>',gente:'<circle cx="9" cy="8" r="3.500"/><path d="M3 20c.500-4 3-6 6-6s5.500 2 6 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2 .800 3 2.800 3.300 5.500"/>',sol:'<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M5.600 18.400L7 17M17 7l1.400-1.400"/>',reloj:'<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>',cand:'<rect x="5" y="11" width="14" height="9" rx="2.500"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',diana:'<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="4"/>',lista:'<path d="M8 7h12M8 12h12M8 17h12M4 7h.010M4 12h.010M4 17h.010"/>',baja:'<path d="M12 4v11M7.500 11l4.500 4.500 4.500-4.500M5 20h14"/>',int:'<rect x="3" y="7" width="18" height="10" rx="5"/><circle cx="16" cy="12" r="2.500"/>',lapiz:'<path d="M5 20h4L20 9l-4-4L5 16zM13.500 7.500l4 4"/>',ok:'<path d="M5 12.500l4.500 4.500L19 7.500"/>',lupa:'<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>',cuadrante:'<path d="M4 6h16M4 12h16M4 18h16M9 4v16"/>',mis:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',solicitudes:'<path d="M7 7h11l-3-3M17 17H6l3 3"/>',gestion:'<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  avisos:'<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>',ajustes:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/>',tel:'<path d="M5 4h4l2 5-3 2a12 12 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',mail:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M4 7l8 6 8-6"/>',chat:'<path d="M4 20l1.5-4A8 8 0 1 1 8.500 19z"/>',papelera:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',mas:'<circle cx="10" cy="8" r="4"/><path d="M3 20c.700-4 3-6 7-6M18 13v6M15 16h6"/>'};
const ico=k=>`<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICO[k]}</svg>`;
const esPC=()=>innerWidth>=1000&&!apaisado(), sinLeer=()=>E?E.avisos.filter(a=>!a.leido).length:0, soyDe=()=>E.cuadrantes.some(c=>c.integrante);
const chips=()=>E.cuadrantes.length>1?`<div class="cq2">${E.cuadrantes.map(c=>`<button data-act="cuad" data-arg="${c.id}" aria-pressed="${c.id===S.q}">${esc(c.nombre)}</button>`).join('')}</div>`:'';
const seg=(a,l)=>`<div class="seg">${l.map(([v,t,on])=>`<button data-act="${a}" data-arg="${v}" aria-pressed="${!!on}">${t}</button>`).join('')}</div>`;
function render(){
  raf=0; const den=!!(S.token&&E); $('#app').hidden=!den; $('#ent').hidden=den;
  if(!den){ $('#sheet').hidden=true; document.body.classList.remove('land','fs'); paint($('#ent'),!S.token?viewEntrada():`<div class="ent"><h1>Guardias</h1><p class="mu">${S.sin?'No hay conexión. Inténtalo de nuevo cuando la tengas.':'Cargando el cuadrante…'}</p>${S.sin?'<button class="bt p" data-act="reintentar">Reintentar</button>':''}</div>`); S.clear.clear(); return; }
  if(!S.data){ $('#tabs').innerHTML=''; $('#cabeza').innerHTML='<h1>Sin cuadrante</h1>'; $('#main').innerHTML='<p>Todavía no estás en ningún cuadrante. Pídeselo a un Master.</p><button class="bt" data-act="salir">Cerrar sesión</button>'; return; }
  renderHeader(); let h; const V={hoy:viewHoy,cambio:viewCambio,cuadrante:viewCuadrante,solicitudes:viewSolicitudes,gestion:viewGestionTab,ajustes:viewAjustes,avisosmios:viewAvisosMios,documentos:secDocs};
  try{ h=V[S.tab](); }catch(err){ console.error(err); h=`<section class="sec"><p class="note warn"><b>Esta pantalla ha dado un error.</b> Haz una captura y envíasela a quien lleva la app: ${esc(String(err&&err.message||err))}</p></section>`; }
  document.body.classList.toggle('flujo',S.tab==='cambio'); document.body.classList.toggle('land',S.tab==='cuadrante'&&S.vista==='mes'&&apaisado()); document.body.classList.toggle('fs',S.fs&&S.tab==='cuadrante'); eraApaisado=apaisado();
  paint($('#main'),(S.sin?'<p class="av">Sin conexión. Ves los últimos datos guardados en este dispositivo.</p>':'')+h);
  const pc=esPC(), hoja=!pc&&S.hoja&&S.sheetDate; let p=''; if(pc||hoja) try{ p=viewSheet(S.sheetDate||S.data.hoy); }catch(err){ console.error(err); p='<p class="note warn">No se puede mostrar este día.</p>'; }
  if(hoja) $('#panel').innerHTML=''; else $('#sheetBody').innerHTML=''; paint($(hoja?'#sheetBody':'#panel'),p); $('#sheet').hidden=!hoja; S.clear.clear();
  plegar(); pintarPads(); ajustarAlto(); verSub(); verHabiles();
  if(S.scrollToday&&S.tab==='cuadrante'&&S.vista==='dias'){ S.scrollToday=false; const t=document.querySelector('.dia.hoy'); if(t) t.scrollIntoView({block:'center'}); }
}
// En Gestión y en el detalle del día, los apartados se abren al tocarlos
const PLEGABLES=new Set(['Añadir a alguien','Fecha de los cambios de orden','Pedir un cambio de guardia','Cambiar mi guardia','Cambiar mi imaginaria','Cambiar mi núcleo de reacción','Nombrar otro núcleo de reacción','Nombrar otra imaginaria','Entra la imaginaria a cubrir una ausencia','Editar este día']);
const clavePl=t=>t.textContent.split(' · ')[0];
function plegar(){ const f=(n,t)=>{ const ab=S.abiertas.has(clavePl(t)); n.classList.add('pl'); n.classList.toggle('abto',ab); t.tabIndex=0; t.setAttribute('role','button'); t.setAttribute('aria-expanded',ab); };
  document.querySelectorAll('.block').forEach(n=>{ const t=n.querySelector(':scope>h4'); if(t&&PLEGABLES.has(clavePl(t))) f(n,t); }); pintarPads(); }
function renderHeader(){
  const d=S.data, yo=E.yo, nr=E.cuadrantes.reduce((n,c)=>n+c.d.cambios.filter(x=>x.estado==='pendiente'&&x.a===yo.id).length,0)+(op('aprobar')?pendientesInc().length:0), nl=op('registro')?noLeidos():0, hayS=nr||(enCuad(yo.id)&&(fun('cambios')||fun('cambiosImag')||fun('cambiosNuc')||fun('solicitudes')))||d.cambios.some(c=>c.de===yo.id||c.a===yo.id)||(op('aprobar')&&fun('solicitudes'));
  const T=[['hoy','Hoy'],['cuadrante','Cuadrante']]; if(hayS&&!d.yo.visor) T.push(['solicitudes','Peticiones',nr]); if(verGestion()) T.push(['gestion','Gestión',nl]);
  if(S.tab==='cambio'&&!S.cb) S.tab='solicitudes'; if(!T.some(t=>t[0]===S.tab)&&!['ajustes','avisosmios','cambio','documentos'].includes(S.tab)) S.tab='hoy';
  const secs=E.secciones.filter(s=>E.cuadrantes.some(c=>c.seccion===s.id)), act=['cambio','documentos'].includes(S.tab)?'solicitudes':S.tab;
  $('#tabs').innerHTML='<span class="logo">Guardias</span>'+T.map(([k,l,n])=>`<button data-act="tab" data-arg="${k}"${act===k?' aria-current="page"':''}><span class="ic">${ico(k==='cuadrante'?'mis':k)}${n?`<span class="bdg">${n>99?'99+':n}</span>`:''}</span>${l}</button>`).join('')+`<div class="cq">${secs.map(s=>`<p>${esc(s.nombre)}</p>`+E.cuadrantes.filter(c=>c.seccion===s.id).map(c=>`<button data-act="cuad" data-arg="${c.id}"${c.id===S.q?' aria-current="true"':''}>${esc(c.nombre)}</button>`).join('')).join('')}</div>`;
  if(S.tab==='cambio'){ $('#cabeza').innerHTML=''; return; }
  if(S.tab==='documentos'){ $('#cabeza').innerHTML=`<button class="rd" data-act="atras" aria-label="Volver">${ico('izq')}</button><div><h1 class="h1s">Documentos</h1><p class="subt">Cambios, vacaciones y permisos</p></div>`; return; }
  if(S.tab==='gestion'&&S.gs){ const g=GS.flatMap(x=>x[1]).find(x=>x[0]===S.gs); $('#cabeza').innerHTML=`<button class="rd" data-act="atras" aria-label="Volver">${ico('izq')}</button><div><h1 class="h1s">${esc(g?g[1]:'Gestión')}</h1><p class="subt">${esc(cu().nombre)}</p></div>`; return; }
  const rol=yo.propietario?'Propietario':d.master?'Master':d.yo.visor?'Visor':'', tit={hoy:'Hola, '+pila(yo.nombre),cuadrante:'Cuadrante',solicitudes:'Peticiones',gestion:'Gestión',ajustes:'Mi cuenta',avisosmios:'Avisos'}[S.tab], sub={hoy:may(diaTxt(E.hoy)),ajustes:yo.nombre,avisosmios:yo.nombre}[S.tab]||cu().nombre, n=sinLeer();
  $('#cabeza').innerHTML=`<div><h1>${esc(tit)}</h1><p class="subt">${esc(sub)}${rol&&['ajustes','hoy'].includes(S.tab)?` <span class="rol m">${rol}</span>`:''}${CONFIG.pruebas?' <span class="rol pr">Pruebas</span>':''}</p></div>${E.avisos.length||fun('avisos')?`<button class="rd" data-act="tab" data-arg="avisosmios" aria-label="Avisos${n?', '+n+' sin leer':''}">${ico('avisos')}${n?`<span class="bdg">${n}</span>`:''}</button>`:''}<button class="rd av-yo" data-act="tab" data-arg="ajustes" aria-label="Mi cuenta">${esc(inic(yo.nombre))}</button>`;
}
// Nombre de pila e iniciales, también con «SDO. APELLIDOS, NOMBRE»
const may=t=>t.charAt(0).toUpperCase()+t.slice(1), sinEmpleo=n=>String(n).replace(/^\s*(sdo|sold|soldado|cbo|cabo|sgto|sargento|bgda|brigada|stte|tte|teniente|cap|capitán|cte|dga)(\s*\.\s*|\s+)(1º\s*)?/i,'').trim();
const pila=n=>{ const p=sinEmpleo(n).split(','), w=(p[1]||p[0]).trim().split(/\s+/)[0]||''; return may(w.toLowerCase()); };
const inic=n=>{ const p=sinEmpleo(n).split(',').map(x=>x.trim()); return (p[1]?p[1].charAt(0)+p[0].charAt(0):p[0].split(/\s+/).slice(0,2).map(w=>w.charAt(0)).join('')).toUpperCase(); };
// «SDO. SOLER VIDAL, IVÁN» → «Iván Soler» para las tarjetas (con el segundo apellido si hay dos iguales)
const PART=/^(de|del|la|las|los|y)$/i, frase=t=>t.toLowerCase().split(/\s+/).filter(Boolean).map((w,i)=>PART.test(w)&&i?w:may(w)).join(' ');
function corto(n,dos){ const b=sinEmpleo(n), p=b.split(',').map(x=>x.trim()); if(!p[1]) return b!==String(n).trim()||b===b.toUpperCase()?frase(b):b; const w=p[0].split(/\s+/); let k=0; for(let v=dos?2:1;v>0&&k<w.length;v--){ while(k<w.length-1&&PART.test(w[k])) k++; k++; } return (frase(p[1].split(/\s+/)[0])+' '+w.slice(0,k).map(x=>PART.test(x)?x.toLowerCase():may(x.toLowerCase())).join(' ')).trim(); }
let cN=null, cM={}; const nomDe=id=>{ if(cN!==E){ cN=E; cM={}; const l={...E.nombres}; E.cuadrantes.forEach(c=>c.d.personas.forEach(p=>l[p.id]=p.nombre)); const v={}; for(const i in l){ const t=corto(l[i]); (v[t]=v[t]||[]).push(i); } for(const t in v) v[t].forEach(i=>cM[i]=v[t].length>1?corto(l[i],1):t); } return cM[id]||corto(nombre(id)); };
const AVC=['#f6a54a','#f2d06b','#f8ccd5','#cfe0f7','#c5dfb6','#d5cbea'], avat=id=>{ let k=0; const N=(S.byId&&S.byId[id]||{}).nombre||E.nombres[id]||nombre(id); for(const c of String(id)) k=(k*31+c.charCodeAt(0))%997; return `<span class="avt" style="background:${AVC[k%AVC.length]}" aria-hidden="true">${esc(inic(N))}</span>`; };
const diaTxt=d=>`${DIASL[D.dow(d)]} ${+d.slice(8)} de ${MESES[+d.slice(5,7)-1]}`, relDia=d=>d===E.hoy?'Hoy, '+diaTxt(d):d===D.add(E.hoy,1)?'Mañana, '+diaTxt(d):may(diaTxt(d));
const lista=l=>l.length<2?l.join(''):l.slice(0,-1).join(', ')+(/^h?i(?!e)/i.test(l[l.length-1])?' e ':' y ')+l[l.length-1], hc=h=>h.replace(/^0/,'');
const horaTxt=(z,d)=>{ const [a,b]=z.ho.split(' a '); return `De ${hc(a)} a ${hc(b)}${b<=a?' del '+DIASL[D.dow(D.add(d,1))]:''}`; };
const titServ=z=>z.h===24?'Guardia de 24 h':z.h?(z.l==='Día'?'Turno de día':'Turno de '+z.l.toLowerCase()):z.k==='Q'?'Núcleo de reacción':z.l;
// ---------- hoy ----------
// Lo próximo de una persona: servicios, imaginarias, actividades y ausencias, con los días libres entre medias
function proximos(id,desde,dias){ const o=[]; let libres=0, aus=null;
  for(let k=0;k<dias;k++){ const d=D.add(desde,k), s=serv(id,d), a=s.find(z=>z.k==='V'||z.k==='P'), l=s.filter(z=>!['L','R','V','P'].includes(z.k));
    if(a&&aus&&aus.l===a.l&&!l.length){ aus.ha=d; continue; } aus=null;
    if(!a&&!l.length){ if(s.length&&s.every(z=>z.k==='L')) libres++; continue; }
    if(libres&&(o.length||libres>1)) o.push({libres}); libres=0; if(a){ aus={d,ha:d,l:a.l,k:a.k}; o.push(aus); } if(l.length) o.push({d,s:l}); }
  return o; }
function linea(l,todo){ const n=todo?l.length:Math.min(l.length,S.mas?40:9);
  return `<div class="lin">${l.slice(0,n).map(x=>{ if(x.libres) return `<div class="lin-l"><i></i>${x.libres===1?'1 día libre':x.libres+' días libres'}</div>`;
    const dd=`<span class="lin-d">${x.d===E.hoy?'hoy':DIAS[D.dow(x.d)]}<b>${+x.d.slice(8)}</b><small>${MESC[+x.d.slice(5,7)-1]}</small></span>`;
    if(x.ha) return `<button class="lin-f" data-act="open" data-arg="${x.d}">${dd}<span class="lin-c k${x.k}"><b>${esc(x.l)}</b><span>${x.ha===x.d?'Solo ese día':'Hasta el '+diaTxt(x.ha)}</span></span></button>`;
    return `<button class="lin-f" data-act="abreq" data-arg="${x.s[0].qi||S.q}|${x.d}">${dd}<span class="lin-g">${x.s.map(z=>`<span class="lin-c k${z.k}${z.h?' g':''}"><b>${esc(titServ(z))}${z.xm?' · Navidad':''}</b><span>${[z.ho?horaTxt(z,x.d):z.k==='Q'?'Localizable':'',E.cuadrantes.length>1&&z.q?esc(z.q):'',z.or?`${z.or.tipo==='vuelta'?'Devolución de ':'Cubres a '}${esc(nomDe(z.or.por))}`:'',z.co&&z.co.length?'Con '+esc(lista(z.co.map(nomDe))):''].filter(Boolean).join('. ')}</span></span>`).join('')}</span></button>`; }).join('')}</div>${n<l.length?'<button class="btn wide" data-act="lin-mas">Ver más</button>':''}`; }
const ahoraHM=()=>new Date().toTimeString().slice(0,5);
function viewHoy(){ const yo=E.yo.id, hoy=E.hoy; let h='', pend='';
  E.cuadrantes.forEach(c=>{ const q=E.cuadrantes.length>1?' · '+esc(c.nombre):''; c.d.cambios.filter(x=>x.estado==='pendiente'&&x.a===yo).forEach(x=>{ pend+=`<button class="pen" data-act="irq" data-arg="${c.id}|solicitudes"><span class="pen-i">${ico('solicitudes')}</span><span class="grow"><b>${esc(pila(nomDe(x.de)))} te pide un cambio</b><span>Su ${x.tipo==='imaginaria'?'imaginaria':x.tipo==='nucleo'?'núcleo':'guardia'} del ${diaTxt(x.fecha)}${q}</span></span><em>${c.d.funciones.firma!==false?'Firmar':'Ver'}</em></button>`; });
    const n=c.d.master&&(c.d.yo.opciones||[]).includes('aprobar')?c.d.inc.filter(i=>i.estado==='pendiente').length:0; if(n) pend+=`<button class="pen" data-act="irq" data-arg="${c.id}|solicitudes"><span class="pen-i">${ico('sol')}</span><span class="grow"><b>${n===1?'1 solicitud':n+' solicitudes'} por aprobar</b><span>Vacaciones y permisos${q}</span></span><em>Ver</em></button>`; });
  if(pend) pend=`<h2 class="tit">Pendiente de ti</h2>${pend}`;
  if(pushHay()&&!S.pushOn&&S.pushVisto&&!ls.get('sinpush')&&(pushVa?Notification.permission==='default':iOS&&!instalada)) pend+=`<div class="pen"><span class="pen-i">${ico('avisos')}</span><button class="grow sinb" data-act="ir-push"><b>Activa las notificaciones</b><span>Para enterarte de los cambios al momento</span></button><button class="rd" data-act="push-no" aria-label="No mostrar más">${ico('x')}</button></div>`;
  if(!soyDe()) return pend+`<h2 class="tit">Hoy de servicio</h2>`+E.cuadrantes.map(c=>{ const x=mo(c).dia(hoy); return `<button class="turno" data-act="abreq" data-arg="${c.id}|${hoy}"><span class="turno-t"><b>${esc(c.nombre)}</b>${ico('der')}</span>${x?x.franjas.map(f=>`<span class="turno-f">${x.franjas.length>1?`<span class="k k${f.n[0]}">${f.n}</span>`:''}<span>${esc(lista(f.ids.filter(Boolean).map(nomDe)))||'Por cubrir'}</span></span>`).join(''):'<span class="mu">Sin empezar</span>'}</button>`; }).join('');
  const l=proximos(yo,hoy,190), ay=serv(yo,D.add(hoy,-1)).find(z=>z.h&&z.ho.split(' a ')[1]<=z.ho.split(' a ')[0]&&ahoraHM()<z.ho.split(' a ')[1]); let z=null, d=null;
  if(ay){ z=ay; d=D.add(hoy,-1); } else { const e=l.find(x=>x.s&&x.s.some(q=>q.h&&!(x.d===hoy&&q.ho.split(' a ')[1]>q.ho.split(' a ')[0]&&ahoraHM()>=q.ho.split(' a ')[1]))); if(e){ d=e.d; z=e.s.find(q=>q.h); } }
  h+=z?`<section class="hero"><p class="he-d">${ay?'Ahora, hasta las '+hc(z.ho.split(' a ')[1]):relDia(d)}</p><h2>${esc(titServ(z))}</h2><p class="he-h">${horaTxt(z,d)}${E.cuadrantes.length>1?'. '+esc(z.q):''}${z.xm?'. Navidad':''}</p>${z.co.length?`<div class="he-g"><span class="avs">${z.co.slice(0,4).map(avat).join('')}</span><span>Con ${esc(lista(z.co.map(nomDe)))}</span></div>`:''}${z.or?`<p class="he-h">⇄ ${z.or.tipo==='vuelta'?'Devolución de ':'Cubres a '}${esc(nomDe(z.or.por))}</p>`:''}<div class="he-b"><button data-act="abreq" data-arg="${z.qi}|${d}">Ver el día</button>${!ay&&d>=hoy&&(E.cuadrantes.find(c=>c.id===z.qi)||{d:{funciones:{}}}).d.funciones.cambios!==false?`<button data-act="cb-ini" data-arg="${z.qi}|${d}">Pedir cambio</button>`:''}</div></section>`:`<section class="hero"><h2>Sin servicios a la vista</h2><p class="he-h">No tienes ninguno en los próximos meses.</p></section>`;
  h+=`<div class="tira">${Array.from({length:7},(_,k)=>{ const x=D.add(hoy,k), s=serv(yo,x), p=s.find(q=>q.h)||s.find(q=>q.k!=='R'&&q.k!=='L')||s[0]||{k:'L',c:'',l:''}; return `<button data-act="abreq" data-arg="${p.qi||''}|${x}" aria-label="${esc(may(diaTxt(x))+': '+(s.map(q=>q.l).join(', ')||'sin cuadrante'))}"><span>${['D','L','M','X','J','V','S'][D.dow(x)]}</span><b class="k${p.k}">${+x.slice(8)}</b><span class="tira-t">${esc(p.c||'')}</span></button>`; }).join('')}</div>`;
  h+=pend+`<div class="acr">${fun('solicitudes')&&enCuad(yo)?`<button data-act="ir-vac">${ico('sol')}Vacaciones</button>`:''}<button data-act="ir-equipo">${ico('tel')}Llamar</button>${fun('notas')?`<button data-act="open" data-arg="${hoy}">${ico('lapiz')}Nota</button>`:''}</div>`;
  const sig=l[0]&&l[0].libres?l.slice(1):l;
  return `<div class="hoy2"><div>${h}</div><div><h2 class="tit">Lo que viene</h2>${sig.length?linea(sig):'<p class="mu">Nada apuntado en los próximos meses.</p>'}</div></div>`; }
// ---------- pedir un cambio, paso a paso ----------
const misGuardias=(me,hoy)=>{ const l=[]; for(let k=0;k<=150;k++){ const d=D.add(hoy,k), x=S.motor.finalOf(d); if(x&&x.fin.includes(me)) l.push(d); } return l; };
const yaPedida=(me,d)=>S.data.cambios.find(c=>c.tipo!=='imaginaria'&&c.tipo!=='nucleo'&&(c.estado==='pendiente'||c.estado==='aceptado')&&c.de===me&&c.fecha===d);
const elige=(act,arg,on,izq,t,sub,no,av)=>`<button class="eli" data-act="${act}" data-arg="${arg}" aria-pressed="${!!on}"${no?' disabled':''}>${izq}<span class="grow"><b>${t}</b>${sub?`<span${av?' class="av-t"':''}>${sub}</span>`:''}</span><i>${on?ico('ok'):''}</i></button>`;
const cuadroDia=d=>`<span class="lin-d">${DIAS[D.dow(d)]}<b>${+d.slice(8)}</b><small>${MESC[+d.slice(5,7)-1]}</small></span>`;
function viewCambio(){ const b=S.cb, me=yoId(), hoy=S.data.hoy, m=S.motor, barra=n=>`<div class="pasos"><button class="rd" data-act="atras" aria-label="Volver">${ico('izq')}</button><span>${[1,2,3].map(i=>`<i${i<=n?' class="on"':''}></i>`).join('')}</span><small>Paso ${n} de 3</small></div>`, tit=(t,s)=>`<h1 class="preg">${t}</h1>${s?`<p class="mu">${s}</p>`:''}`;
  if(b.paso===1){ const l=misGuardias(me,hoy); return barra(1)+chips()+tit('¿Qué guardia quieres cambiar?')+(l.length?`<div class="elis">${l.map(d=>{ const y=yaPedida(me,d), x=dia(d), f=x.franjas.find(z=>z.ids.includes(me)); return elige('cb-d',d,b.d===d,cuadroDia(d),f.h===24?'Guardia de 24 h':'Turno de '+f.n.toLowerCase(),y?'Ya pedida a '+esc(nombre(y.a)):esc(lista(f.ids.filter(i=>i&&i!==me).map(nomDe))),!!y); }).join('')}</div>`:'<p class="note">No tienes guardias en los próximos meses.</p>'); }
  const d=b.d, x=dia(d), qd=diaTxt(d);
  if(b.paso===2){ const q=sinTilde(S.cbB||''), P=S.orden.filter(p=>p.id!==me).map(p=>{ const no=motivoNo(p.id,d,x.fin), pg=!no&&m.seguida(p.id,d)?problemaCambio(d,me,p.id,null):''; return {p,no,pg}; }), si=P.filter(z=>!z.no&&sinTilde(z.p.nombre).includes(q)).sort((a,c)=>!!a.pg-!!c.pg), no=P.filter(z=>z.no), prox=id=>{ for(let k=0;k<70;k++){ const e=D.add(hoy,k); if(e!==d&&m.finalOf(e)&&m.finalOf(e).fin.includes(id)) return 'Su próxima guardia es el '+fmt(e); } return 'Sin guardias cerca'; };
    return barra(2)+tit(`¿Quién hace tu guardia del ${qd}?`,'Solo salen los que pueden ese día.')+`<label class="busca">${ico('lupa')}<input id="cb-bus" autocomplete="off" placeholder="Buscar" aria-label="Buscar a un compañero"></label><div class="elis">${si.map(z=>elige('cb-con',z.p.id,b.con===z.p.id,avat(z.p.id),esc(z.p.nombre),z.pg?'Quedaría en espera: '+esc(z.pg):prox(z.p.id),0,z.pg)).join('')||'<p class="mu" style="padding:14px 0">Nadie con ese nombre puede ese día.</p>'}</div>${no.length?`<button class="btn wide ghost" data-act="cb-todos">${b.todos?'Ocultar':'Ver'} a los que no pueden (${no.length})</button>${b.todos?`<div class="elis">${no.map(z=>elige('','',0,avat(z.p.id),esc(z.p.nombre),esc(may(z.no)),1)).join('')}</div>`:''}`:''}<div class="pie-f"><button class="btn pri" data-act="cb-sig"${b.con?'':' disabled'}>${b.con?'Seguir con '+esc(pila(nombre(b.con))):'Elige a alguien'}</button></div>`; }
  const con=b.con, nc=esc(pila(nombre(con))), l=[]; for(let k=0;k<=91;k++){ const e=D.add(hoy,k); if(e===d) continue; const f=m.finalOf(e); if(!(f&&f.fin.includes(con))) continue; const u=m.unavail(me,e); if(f.fin.includes(me)||u) continue; l.push(e); }
  const vis=l.filter((e,i)=>b.fechas||i<4||e===b.vuelta), v=l.includes(b.vuelta)?b.vuelta:'', nota=e=>{ const pb=problemaCambio(d,me,con,e||null); return pb?'Quedará en espera: '+esc(pb):probsImag(d,me,con,e||null).length?'Habrá que nombrar otra imaginaria':''; };
  const pims=probsImag(d,me,con,v||null), pnus=probsNuc(d,me,con,v||null), n0=nota('');
  let im=''; if(pims.length){ const m1=motorCon(stCli(),[{tipo:'guardia',fecha:d,de:me,a:con,vuelta:v||null}]); im=`<div class="note warn" style="margin:8px 0">Con este cambio, ${pims.map(p=>`<b>${esc(nombre(p.id))}</b> quedaría de imaginaria el <b>${fmt(p.dia)}</b> y ${esc(p.motivo)}`).join('; ')}. Elige quién hará esa imaginaria: tendrá que aceptarlo y firmar, igual que tu compañero.</div>`+pims.map((p,k)=>`<label class="f" for="sw-im-${k}">Imaginaria del ${fmt(p.dia)} en lugar de ${esc(nombre(p.id))}<select id="sw-im-${k}" data-dia="${p.dia}" data-de="${p.id}"><option value="">Elige…</option>${S.orden.filter(z=>z.id!==p.id).map(z=>{ const nn1=m1.nucleoOf(p.dia), mo=m1.imagOf(p.dia).lista.includes(z.id)?'ya está de imaginaria':m1.motivoNoImag(z.id,p.dia)||(nn1&&nn1.lista.includes(z.id)?'está de núcleo de reacción':''); return `<option value="${z.id}"${mo?' disabled':''}>${esc(z.nombre)}${mo?' — '+esc(mo):''}</option>`; }).join('')}</select></label>`).join(''); }
  return barra(3)+tit(`¿Qué día se lo devuelves a ${nc}?`,`${nc} hace tu guardia del ${qd}.`)+`<input type="hidden" id="sw-con" data-fresh value="${con}"><input type="hidden" id="sw-vuelta" data-fresh value="${v}"><div class="elis">${elige('cb-v','',!v,`<span class="lin-d nada">${ico('x')}</span>`,'Sin devolución',n0,0,n0)}${vis.map(e=>{ const t=nota(e); return elige('cb-v',e,v===e,cuadroDia(e),may(diaTxt(e)),t||'Guardia de '+nc,0,t); }).join('')}</div>${vis.length<l.length?`<button class="btn wide ghost" data-act="cb-fechas">Ver más fechas (${l.length-vis.length})</button>`:''}
  ${im}${nucHtml(d,me,con,v||null,pnus)}${fun('firma')?`<section class="sec"><h3>Tu firma</h3>${padHtml('firma-sol')}</section>`:''}<p class="mu sm" style="text-align:center">${nc} tiene que aceptarlo${fun('firma')?' y firmar':''}. Hasta entonces no cambia nada.</p><div class="pie-f fin"><button class="btn pri" data-act="sw-save" data-arg="${d}">${fun('firma')?'Firmar y enviar':'Enviar'}</button></div>`; }
function atras(){ if(S.hoja&&!esPC()){ ACT.close(); return true; } if(S.tab==='cambio'){ const b=S.cb; if(b.paso>(b.dir?2:1)){ b.paso--; rerender(); } else { S.cb=null; S.tab=b.de||'solicitudes'; rerender(); } window.scrollTo(0,0); return true; } if(S.tab==='documentos'){ S.tab=S.docDe||'solicitudes'; rerender(); window.scrollTo(0,0); return true; } if(S.tab==='gestion'&&S.gs){ S.gs=null; rerender(); window.scrollTo(0,0); return true; } if(S.token&&S.tab!=='hoy'){ ACT.tab('hoy'); return true; } return false; }
history.replaceState({b:0},''); history.pushState({b:1},''); addEventListener('popstate',()=>{ if(atras()) history.pushState({b:1},''); else history.back(); });
function barraMes(y,mo2,hoy,sinMes){ const b=(S.data.bloqueos||{})[S.month];
  return (sinMes?'':`<div class="cab"><button class="rd" data-act="prev" aria-label="Mes anterior">‹</button><h2>${MESES[mo2-1]} ${y}${b?' <span title="Mes bloqueado" style="font-size:.7em">🔒</span>':''}</h2>${S.month!==hoy.slice(0,7)?'<button class="bt" data-act="hoy">Hoy</button>':''}<button class="rd" data-act="next" aria-label="Mes siguiente">›</button></div>`); }
const segCua=()=>seg('vista',[['dias','Semana',S.vista==='dias'],['mes','Mes',S.vista==='mes'],['cal',soyDe()?'Mi mes':'Personas',S.vista==='cal'],['equipo','Equipo',S.vista==='equipo']]);
const sinTilde=t=>String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
// La tabla del mes ocupa el alto que queda debajo de ella (menos la leyenda), con un mínimo legible
// Móvil en horizontal (pantalla baja y más ancha que alta)
function apaisado(){ const w=window.innerWidth||0, h=window.innerHeight||0; return w>h&&h>0&&h<=600; }
function ajustarApaisado(g){
  const W=document.documentElement.clientWidth||window.innerWidth, H=window.innerHeight, top=g.getBoundingClientRect().top;
  const filas=+(g.style.getPropertyValue('--filas')||30), dias=g.querySelectorAll('thead th').length-2;
  const rh=Math.max(8,Math.floor((H-top-3)/filas));
  const nw=Math.round(Math.min(190,Math.max(92,W*0.19)));
  const cw=(W-nw-10)/(dias+2.4);
  const fz=Math.max(7,Math.min(13,rh*0.74,cw*0.5));
  g.style.setProperty('--rh',rh+'px'); g.style.setProperty('--nw',nw+'px'); g.style.setProperty('--fz',fz.toFixed(1)+'px');
}
function ajustarAlto(){
  const g=document.getElementById('mesgrid'); if(!g||!g.getBoundingClientRect) return;
  if(g.classList.contains('land')) return ajustarApaisado(g);
  const top=g.getBoundingClientRect().top+(window.scrollY||0);
  let pie=0, n=g.nextElementSibling; while(n){ pie+=n.offsetHeight||0; n=n.nextElementSibling; }
  g.style.setProperty('--alto-libre',Math.round(top+pie+16)+'px');
}
let eraApaisado=null;
function cambioPantalla(){ const a=apaisado(); if(a!==eraApaisado){ eraApaisado=a; if(S.data&&S.tab==='cuadrante'&&S.vista==='mes'){ rerender(); return; } } ajustarAlto(); }
window.addEventListener('resize',cambioPantalla); window.addEventListener('orientationchange',()=>setTimeout(cambioPantalla,250));
// Vista de mes completo: integrantes en filas, días en columnas (como el Excel)
function viewMesCompleto(y,mo,n,me,hoy){
  const inc=S.data.inc.filter(i=>i.estado==='aprobada'&&i.tipo!=='presente');
  const pres=S.data.inc.filter(i=>i.estado==='aprobada'&&i.tipo==='presente');
  const dias=[]; for(let i=1;i<=n;i++){ const d=`${S.month}-${pad2(i)}`; dias.push({d,i,dw:D.dow(d),x:dia(d)}); }
  const land=apaisado(), aj=S.ajustar||land, etq={};
  // Si el orden cambia a mitad de mes, se pintan dos cuadrantes: hasta ese día con el orden anterior y desde ese día con el nuevo
  const tramos=[]; for(const c of dias){ const o=S.motor.ordenDe(c.d); const u=tramos[tramos.length-1]; if(u&&u.o===o) u.dias.push(c); else tramos.push({o,dias:[c]}); }
  const filasDe=o=>o.map(id=>S.byId[id]||{id,nombre:nombre(id)});
  const filasTot=tramos.reduce((t,x)=>t+x.o.length+1,0)+(tramos.length>1?tramos.length:0);
  let h=`<div class="row mg-bar" style="margin-bottom:8px;gap:6px;align-items:center"><button class="btn sm" data-act="fs">${S.fs?'Salir de pantalla completa':'⤢ Pantalla completa'}</button>${(S.data.bloqueos||{})[S.month]?'<span class="small">🔒 Mes bloqueado</span>':''}</div>
  <div class="mesgrid${land?' land':''}" id="mesgrid" style="--filas:${filasTot}">`;
  const tablaTramo=(dias,filas)=>{ let h=`<table class="mg">${aj?`<colgroup><col class="c-n">${dias.map(()=>'<col>').join('')}<col class="c-t"></colgroup>`:''}<thead><tr><th class="mg-n" scope="col">${aj&&!land?'':land?MESES[mo-1].slice(0,3):'Integrante'}</th>`;
  for(const c of dias) h+=`<th scope="col" class="${c.dw===0||c.dw===6?'wk':''}${c.d===hoy?' hoy':''}${c.x&&c.x.xmas?' xm':''}"><button class="mg-d" data-act="open" data-arg="${c.d}" aria-label="${esc(fmtLong(c.d))}"><span>${['D','L','M','X','J','V','S'][c.dw]}</span>${c.i}</button></th>`;
  h+=`<th scope="col" class="mg-t">G</th></tr></thead><tbody>`;
  const notas={}; for(const c of dias) notas[c.d]=notasDe(c.d);
  const bq=(S.data.bloqueos||{})[S.month];
  const esp={}; S.data.cambios.filter(c=>c.estado==='espera'&&!c.anulado).forEach(c=>{ const t='Cambio en espera con '; [[c.fecha,c.de,c.a],[c.vuelta,c.a,c.de]].forEach(([dd,p1,p2])=>{ if(!dd) return; (esp[dd]=esp[dd]||{})[p1]=t+nombre(p2)+': '+(c.esperaTxt||''); }); });
  for(const p of filas){
    let g=0, fila='';
    for(const c of dias){
      const x=c.x; let cls='', t='', tit='';
      const i0=inc.find(i=>i.miembroId===p.id&&i.desde<=c.d&&c.d<=(i.hasta||i.desde));
      const nn=notas[c.d][p.id]; let nota=nn?nn.t:'';
      const soloEd=nn&&nn.edicion&&!nn.cambio;
      const imag=x&&x.imaginaria.includes(p.id);
      if(x&&x.fin.includes(p.id)){ const fr=x.franjas.find(f=>f.ids.includes(p.id)); cls='g'; t='G'; if(x.franjas.length>1){ t=fr.n[0]; cls+=' f'+t; } g++; if(soloEd) cls+=' ed'; else if(nn){ cls+=' cb'; if(nn.edicion) cls+=' ed'; } }
      else if(soloEd){ cls='ed'; t=imag?'i':'–'; }
      else if(nn){ cls='cd'+(imag?' im':''); t=imag?'i':''; }
      else if(i0&&i0.tipo==='vacaciones'){ cls='v'; t='V'; }
      else if(i0){ cls='p'; t=etiquetaInc(i0).l; tit=' · '+nomInc(i0); }
      else if(x&&x.imaginaria.includes(p.id)){ cls='im'; t='i'; }
      else if(x&&(x.nucleo||[]).includes(p.id)){ cls='nu'; t='N'; tit=' · Núcleo de reacción (localizada)'; }
      if(pres.some(i=>i.miembroId===p.id&&i.desde<=c.d&&c.d<=(i.hasta||i.desde))){ t=t?t+'·T':'T'; cls+=' t'; }
      { const ac=actsDe(c.d).filter(a=>a.personas.includes(p.id)); if(ac.length){ cls+=' t'; if(!t) t='A'; tit+=' · '+ac.map(a=>a.tipo+' '+a.desde+'–'+a.hasta).join(', '); } }
      const ne=esp[c.d]&&esp[c.d][p.id]; if(ne){ cls+=' esp'; nota=nota?nota+'\n'+ne:ne; if(!t) t='⏳'; }
      if(c.dw===0||c.dw===6) cls+=' wk'; if(c.d===hoy) cls+=' hoy';
      tit=`${p.nombre} · ${fmt(c.d)}${tit}${nota?'\n'+nota:''}`;
      fila+=`<td class="${cls.trim()}" title="${esc(tit)}"${nota?` data-act="nota" data-arg="${esc(p.nombre+' · '+fmt(c.d)+'\n'+nota)}"`:''}>${t}</td>`;
    }
    h+=`<tr class="${p.id===me?'yo':''}"><th scope="row" class="mg-n" title="${esc(p.nombre)}">${esc(aj&&!land?etq[p.id]:p.nombre)}</th>${fila}<td class="mg-t">${g}</td></tr>`;
  }
  h+=`</tbody></table>`; return h; };
  tramos.forEach((t,k)=>{
    if(tramos.length>1){ const a=t.dias[0].i, b=t.dias[t.dias.length-1].i; h+=`<p class="mg-tramo">${a===b?'Día '+a:'Del '+a+' al '+b} de ${MESES[mo-1]} · ${k===0?'orden anterior':'orden nuevo'}</p>`; }
    h+=tablaTramo(t.dias,filasDe(t.o));
  });
  h+=`</div>
  <div class="legend" style="padding-top:10px">${(()=>{ const n=new Map(); [1,8,15,22,28].forEach(i=>{ const y=dia(S.month+'-'+pad2(i)); if(y) y.franjas.forEach(z=>n.set(z.n,z)); }); const co={Guardia:'var(--g)','Mañana':'#f2d06b','Día':'#f2d06b',Tarde:'#ee9168',Noche:'#33566e'}; return [...n.keys()].map(k=>`<span><i class="sw" style="background:${co[k]}"></i>${k[0]} ${k}</span>`).join(''); })()}<span><i class="sw" style="background:var(--v)"></i>V Vacaciones</span><span><i class="sw" style="background:var(--p)"></i>B Baja · P Permiso · ${Object.values(PERMISOS).map(v=>v.l+' '+v.n).join(' · ')}</span><span>T Presente / tiro · A Actividad</span><span><i class="sw" style="background:linear-gradient(225deg,#d0312d 0 50%,var(--g) 50%)"></i>Guardia por cambio (toca para ver)</span><span>⏳ Cambio en espera</span><span><i class="sw" style="background:linear-gradient(225deg,#d0312d 0 50%,transparent 50%)"></i>Guardia cedida</span><span>– Quitado a mano</span><span><i class="sw" style="background:linear-gradient(135deg,#2f7dd1 0 50%,transparent 50%)"></i>Editado a mano (toca para ver el motivo)</span><span><i class="sw" style="background:#f8ccd5"></i>i Imaginaria</span><span><i class="sw" style="background:#e6eefb"></i>N Núcleo de reacción (localizada)</span></div>
  <p class="small muted">Desliza la tabla hacia la derecha para ver el resto del mes. Toca un día de la cabecera para ver el detalle, o una casilla marcada para ver con quién es el cambio.</p>`;
  return h;
}
function viewCuadrante(){
  if(S.vista==='cal') return segCua()+viewMis();
  if(!S.orden.length) return `<div class="empty"><h2>Cuadrante en preparación</h2><p>Todavía no hay integrantes en el cuadrante.</p></div>`;
  const [y,mo]=S.month.split('-').map(Number), n=D.dim(y,mo), me=yoId(), hoy=S.data.hoy;
  if(S.vista==='equipo') return segCua()+chips()+viewEquipo();
  if(S.vista==='mes') return segCua()+chips()+barraMes(y,mo,hoy)+viewMesCompleto(y,mo,n,me,hoy);
  const ini=S.sem||hoy, fin=D.add(ini,6), solo=S.solo&&soyDe(), p0=dia(D.add(ini,-1));
  let rows='', prevTipo=p0?p0.tipo:'none';
  if(!solo) for(let i=0;i<7;i++){ const d=D.add(ini,i), x=dia(d), tipo=x?x.tipo:'none';
    if((tipo!==prevTipo||i===0)&&x&&x.xmas) rows+=bandXmas(x);
    else if(tipo==='normal'&&x&&!x.sobra&&(prevTipo==='nav1'||prevTipo==='nav2')) rows+=`<div class="nav v"><b>Vuelve el cuadrante corrido</b><span>Entran los que habría tocado sin el corte de Navidad.</span></div>`;
    if(x&&dia(D.add(d,-1))&&S.motor.ordenDe(d)!==S.motor.ordenDe(D.add(d,-1))) rows+=`<div class="nav v"><b>Orden nuevo desde el ${fmt(d)}</b><span>Cambia el orden de los integrantes. Los días anteriores siguen con el de antes.</span></div>`;
    rows+=rowHtml(d,x,me,hoy); prevTipo=tipo; }
  return segCua()+chips()+`<div class="cab sem-c">${solo?'<h2>Lo mío</h2>':`<button class="rd" data-act="sem" data-arg="-7" aria-label="Semana anterior">${ico('izq')}</button><h2>${ini===hoy?'Desde hoy':`${+ini.slice(8)}${ini.slice(5,7)!==fin.slice(5,7)?' '+MESC[+ini.slice(5,7)-1]:''} al ${+fin.slice(8)} ${MESC[+fin.slice(5,7)-1]}`}</h2>${ini!==hoy?'<button class="btn sm" data-act="sem" data-arg="0">Hoy</button>':''}<button class="rd" data-act="sem" data-arg="7" aria-label="Semana siguiente">${ico('der')}</button>`}${soyDe()&&(solo||ini===hoy)?`<button class="btn sm solo" data-act="solo" aria-pressed="${solo}">Solo lo mío</button>`:''}</div>`+(solo?linea(proximos(me,hoy,190)):`<div class="ag">${rows}</div>`);
}
function bandXmas(x){
  const g=S.motor.sched(x.d).groups[x.xmas.Y], s=x.xmas.start;
  const ini=x.xmas.block===1?s:D.add(s,7), fin=D.add(ini,6), grp=g?(x.xmas.block===1?g.A:g.B):[];
  return `<details class="nav"><summary><b>${x.xmas.block===1?'Nochebuena':'Nochevieja'}, ${fmt(ini)} al ${fmt(fin)}</b><small>Ver quién</small></summary><span>${x.xmas.block===1?'1ª mitad':'2ª mitad'} (${grp.length}): ${grp.map(id=>esc(nombre(id))).join(', ')}.${x.xmas.block===1?` Cuadrante cortado el ${fmt(D.add(s,-1))}.`:''}</span></details>`;
}
function rowHtml(d,x,me,hoy){
  const dw=D.dow(d), cls=['dia']; if(dw===0||dw===6) cls.push('fs'); if(dw===1) cls.push('lu'); if(d===hoy) cls.push('hoy'); const dd=`<span class="dn">${DIAS[dw]}<b>${+d.slice(8)}</b></span>`;
  if(!x) return `<div class="${cls.join(' ')}" style="opacity:.6">${dd}<span class="mu" style="align-self:center">Antes del inicio del cuadrante</span></div>`;
  if(x.xmas) cls.push('xm'); if(x.fin.includes(me)) cls.push('mi'); const nts=notasDe(d), ma=fun('marcas'), esp=S.data.cambios.filter(c=>(c.estado==='espera'||c.estado==='pendiente')&&!c.anulado&&c.tipo==='guardia'&&(c.fecha===d||c.vuelta===d));
  let i=-1; const nm=x.franjas.map(f=>(x.franjas.length>1?`<span class="frn"><span class="k k${f.n[0]}">${f.n}</span>${f.de} a ${f.a}</span>`:'')+f.ids.map(id=>{ i++; const o=x.origen[i], ed=ma&&x.editado&&id&&nts[id]&&nts[id].edicion; if(!id) return x.sobra&&x.sobra[i]?'':'<span class="pn va">Por cubrir</span>'; const tri=o&&(o.cadena||(o.sw&&o.sw.enlace));
    return `<span class="pn${id===me?' yo':''}${ma&&o?tri?' m3':' mc':''}${ed?' me':''}"${nts[id]?` title="${esc(nts[id].t)}"`:''}>${ma&&o?`<i>${o.tipo==='cobertura'?'↪':tri?'⇄³':'⇄'}</i> `:''}${id===me?'Tú':esc(nomDe(id))}</span>`; }).join('')).join('');
  const fl=[], conf=x.pres.filter(p=>p.conf), pn=x.pres.length-conf.length; if(x.fin.includes(me)) fl.push(['tuya',x.franjas.length>1?'Tu turno':'Tu guardia']); if(x.imaginaria.includes(me)) fl.push(['kI','Tu imaginaria']); if((x.nucleo||[]).includes(me)) fl.push(['nuc-chip','Tu núcleo de reacción']);
  actsDe(d).forEach(a=>fl.push(a.personas.includes(me)?['kA',a.tipo+', vas tú']:['kR',a.tipo+' · '+a.personas.length])); if(ma&&esp.length) fl.push(['wn','⏳ Cambio '+(esp[0].estado==='espera'?'en espera':'por firmar')]); if(x.editado) fl.push(['ed','Editado a mano']);
  if(conf.length) fl.push(['wn','Presente/tiro afectado · '+conf.length]); if(pn) fl.push(['kR','Presente/tiro · '+pn]); if(x.avisos.length) fl.push(['wn',x.avisos.length===1?'1 no disponible':x.avisos.length+' no disponibles']); if((E.notas||{})[d]) fl.push(['no',E.notas[d]]);
  return `<button class="${cls.join(' ')}" data-act="open" data-arg="${d}">${dd}<span class="nm">${nm}</span>${fl.length?`<span class="fg">${fl.map(z=>`<span class="${z[0]}">${esc(z[1])}</span>`).join('')}</span>`:''}</button>`;
}
// ---------- equipo y contactos ----------
const telNum=t=>{ const n=String(t||'').replace(/[^\d+]/g,''); return n.startsWith('+')?n:n.startsWith('00')?'+'+n.slice(2):n.length===9?'+34'+n:n; };
function botonesCt(id,todo){ const p=S.byId[id]; if(!p||(!p.telefono&&!p.email)) return ''; const n=telNum(p.telefono), N=esc(p.nombre);
  return `<span class="ct">${p.telefono?`<a class="rd" href="tel:${esc(n)}" aria-label="Llamar a ${N}">${ico('tel')}</a><a class="rd" href="https://wa.me/${esc(n.replace('+',''))}" target="_blank" rel="noopener" aria-label="WhatsApp a ${N}">${ico('chat')}</a>`:''}${p.email&&(todo||!p.telefono)?`<a class="rd" href="mailto:${esc(p.email)}" aria-label="Correo a ${N}">${ico('mail')}</a>`:''}${todo?`<button class="rd" data-act="vcard" data-arg="${id}" aria-label="Guardar a ${N} en contactos">${ico('mas')}</button>`:''}</span>`; }
function viewEquipo(){ const yo=S.data.yo, b=sinTilde(S.bEq||''), l=S.orden.filter(p=>sinTilde(p.nombre).includes(b)), con=S.orden.filter(p=>p.id!==yo.id&&(p.telefono||p.email));
  let h=''; if(enCuad(yo.id)&&fun('contactos')&&(!yo.telefono&&!yo.email||!yo.visible)) h+=`<p class="note" style="margin-bottom:12px">${yo.telefono||yo.email?'Tus compañeros no ven tu teléfono ni tu correo.':'Añade tu teléfono y tu correo para que tus compañeros puedan localizarte.'} <button class="btn sm" data-act="ir-contacto">${yo.telefono||yo.email?'Cambiarlo':'Añadirlos'}</button></p>`;
  if(!fun('contactos')) h+=`<p class="note" style="margin-bottom:12px">Los contactos están desactivados en este cuadrante${S.data.master?'; como Master los sigues viendo':''}.</p>`;
  h+=`<label class="f" for="b-eq">Buscar<input id="b-eq" autocomplete="off" placeholder="Nombre o apellido"></label><ul class="list eq">${l.map((p,i)=>`<li class="li"><div class="grow"><b>${esc(p.nombre)}</b>${p.id===yo.id?' <span class="muted">(tú)</span>':''}<div class="small muted">${[p.telefono&&esc(p.telefono),p.email&&esc(p.email)].filter(Boolean).join(' · ')||'Sin contacto'}</div></div>${p.id===yo.id?'':botonesCt(p.id,1)}</li>`).join('')||'<li class="li muted">Ningún nombre coincide.</li>'}</ul>`;
  if(con.length) h+=`<button class="bt" data-act="vcard-todos">Guardar los ${con.length} en mis contactos</button>`; return h; }
const vc=p=>{ const e=t=>String(t).replace(/([\\;,])/g,'\\$1'); return ['BEGIN:VCARD','VERSION:3.0','FN:'+e(p.nombre),'N:'+e(p.nombre)+';;;;',p.telefono?'TEL;TYPE=CELL:'+telNum(p.telefono):'',p.email?'EMAIL:'+e(p.email):'','NOTE:'+e(cu().nombre),'END:VCARD'].filter(Boolean).join('\r\n')+'\r\n'; };
// ---------- detalle de día ----------
// Por qué un compañero no puede hacer la guardia del día d (o '' si puede).
// Tener guardia el día antes o después no lo impide: depende de la devolución que se elija.
function motivoNo(id,d,fin){
  if(fin.includes(id)) return 'ya está de guardia ese día';
  const u=S.motor.unavail(id,d); return u?'está de '+u:'';
}
// Simula el cuadrante con el cambio y devuelve el problema (o '' si es válido): nadie puede quedar con dos guardias seguidas
const cachePb={};
function problemaCambio(d,de,a,v){
  const k=S.q+[S.data.version,d,de,a,v||''].join('|'); if(k in cachePb) return cachePb[k];
  return cachePb[k]=problemaCambio0(d,de,a,v);
}
function stCli(){ return stDe(S.data); }
// Reglas de imaginaria (de aquí en adelante): un cambio de guardia no puede dejar a nadie de imaginaria saliente o de permiso
const cachePi={}, cachePl={};
function probsNuc(d,de,a,v){ const k='n|'+S.q+[S.data.version,d,de,a,v||''].join('|'); if(k in cachePl) return cachePl[k]; return cachePl[k]=problemasNucleoNuevos(stCli(),[{tipo:'guardia',fecha:d,de,a,vuelta:v||null}],S.data.hoy); }
// Núcleo de reacción que pisa el cambio: lo hace quien hace el cambio (por defecto) o se elige a otro compañero, que firmará
function nucHtml(d,me,con,v,pn){
  if(!pn.length) return '';
  const m1=motorCon(stCli(),[{tipo:'guardia',fecha:d,de:me,a:con,vuelta:v}]);
  return `<div class="note" style="margin:8px 0;background:var(--nub);color:var(--nut)">Con este cambio, ${pn.map(p=>`<b>${esc(nombre(p.id))}</b> está de núcleo de reacción el <b>${fmt(p.dia)}</b> y ${esc(p.motivo)}`).join('; ')}. Ese núcleo lo tiene que hacer quien hace el cambio, o buscad a otro compañero que lo haga (tendrá que firmar).</div>`+
    pn.map((p,k)=>{ const otro=p.id===me?con:me; const lst=m1.nucleoOf(p.dia)||{lista:[]};
      const opt=id=>{ const mo=lst.lista.includes(id)?'ya está de núcleo':m1.motivoNoNucleo(id,p.dia)||''; return {id,mo}; };
      const prim=opt(otro), resto=S.orden.filter(m=>m.id!==p.id&&m.id!==otro).map(m=>opt(m.id));
      return `<label class="f" for="sw-nu-${k}">Núcleo de reacción del ${fmt(p.dia)} en lugar de ${esc(nombre(p.id))}<select id="sw-nu-${k}" data-dia="${p.dia}" data-de="${p.id}"><option value="">Elige…</option>`+
        `<option value="${otro}"${prim.mo?' disabled':' selected'}>${esc(nombre(otro))} (${otro===me?'tú, que haces el cambio':'quien hace el cambio contigo'})${prim.mo?' — '+esc(prim.mo):''}</option>`+
        resto.map(o=>`<option value="${o.id}"${o.mo?' disabled':''}>${esc(nombre(o.id))}${o.mo?' — '+esc(o.mo):''}</option>`).join('')+`</select></label>`; }).join('');
}
function probsImag(d,de,a,v){ const k=S.q+[S.data.version,d,de,a,v||''].join('|'); if(k in cachePl) return cachePl[k]; return cachePl[k]=problemasImagNuevos(stCli(),[{tipo:'guardia',fecha:d,de,a,vuelta:v||null}],S.data.hoy); }
function problemaImag(d,de,a,v){
  const k=S.q+[S.data.version,d,de,a,v||''].join('|'); if(k in cachePi) return cachePi[k];
  return cachePi[k]=problemaImagCambio(stCli(),{tipo:'guardia',fecha:d,de,a,vuelta:v||null},S.data.hoy,nombre)||'';
}
function problemaCambio0(d,de,a,v){
  const sim=crearMotor(Object.assign(stCli(),{cambios:S.data.cambios.concat([{id:'sim',fecha:d,de,a,vuelta:v||null,creado:'~',estado:'firmado'}])}));
  const chk=(id,dd,quien)=>{ const f=sim.finalOf(dd); if(!f||!f.fin.includes(id)) return []; return [D.add(dd,-1),D.add(dd,1)].filter(x=>{ const g=sim.finalOf(x); return g&&g.fin.includes(id)&&pegadas(sim,id,x,dd); })
    .map(sg=>`${quien} ${quien==='tú'?'tendrías':'tendría'} guardia el ${fmt(sg<dd?sg:dd)} y el ${fmt(sg<dd?dd:sg)}; antes ${quien==='tú'?'tienes':'tiene'} que cambiar la del ${fmt(sg)}`); };
  return chk(a,d,nombre(a).split(' ').slice(-2).join(' ')).concat(v?chk(de,v,'tú'):[]).join(' · ');
}
// Todos aparecen; los que no pueden salen en gris, sin poder elegirse, con el motivo
function opcionesCambio(d,sel,fin){
  const me=yoId();
  return S.orden.filter(m=>m.id!==me).map(m=>{ const mo=motivoNo(m.id,d,fin);
    return `<option value="${m.id}"${mo?' disabled':m.id===sel?' selected':''}>${esc(m.nombre)}${mo?' — '+mo:''}</option>`; }).join('');
}
// ¿Tendría esta persona guardia pegada a d2, sin contar el día que deja (libre)?

function opciones(d,sel,excl){
  return S.orden.map(m=>{ const u=S.motor.unavail(m.id,d); const dis=excl&&excl.includes(m.id); return `<option value="${m.id}"${m.id===sel?' selected':''}${dis?' disabled':''}>${esc(m.nombre)}${u?' — '+u:''}</option>`; }).join('');
}
function viewSheet(d){
  const x=dia(d), me=yoId(), hoy=S.data.hoy;
  if(!x) return `<div class="sh-head"><div><p class="eyebrow">Sin cuadrante</p><h2>${esc(fmtLong(d))}</h2></div><button class="btn sm cie" data-act="close">Cerrar</button></div><p class="muted">Este día es anterior al inicio del cuadrante.</p>`;
  const tg=[]; if(x.fin.includes(me)) tg.push(['tuya',x.franjas.length>1?'Tu turno':'Tu guardia']); if(x.imaginaria.includes(me)) tg.push(['kI','Tu imaginaria']); if((x.nucleo||[]).includes(me)) tg.push(['nuc-chip','Tu núcleo']); if(x.xmas) tg.push(['xma',x.xmas.block===1?'Nochebuena':'Nochevieja']); if(x.editado) tg.push(['ed','Editado a mano']);
  let h=`<div class="sh-head"><button class="rd cie" data-act="close" aria-label="Cerrar">${ico('x')}</button><span></span><button class="rd" data-act="dia-mov" data-arg="-1" aria-label="Día anterior">${ico('izq')}</button><button class="rd" data-act="dia-mov" data-arg="1" aria-label="Día siguiente">${ico('der')}</button></div>${tg.length?`<div class="fg tgs">${tg.map(t=>`<span class="${t[0]}">${t[1]}</span>`).join('')}</div>`:''}<h2 class="dia-t">${may(diaTxt(d))}</h2><p class="mu dia-h">${esc(cu().nombre)}${x.franjas.length===1?`. De ${hc(x.franjas[0].de)} a ${hc(x.franjas[0].a)} del ${DIASL[D.dow(D.add(d,1))]}`:''}</p>`;
  h+=`<ol class="slots">`+x.fin.map((id,i)=>{ const pt=x.franjas[0].ids.length||1, cab=x.franjas.length>1&&i%pt===0?`<li class="frn"><span class="k k${x.franjas[i/pt].n[0]}">${x.franjas[i/pt].n}</span>${x.franjas[i/pt].de} a ${x.franjas[i/pt].a}</li>`:'';
    if(!id&&x.sobra&&x.sobra[i]) return cab; const o=x.origen[i]; let sub='';
    if(o&&o.tipo==='cobertura') sub=`Imaginaria: cubre a ${esc(nombre(o.por))}`;
    else if(o) sub=o.tipo==='cambio'?`Cambio: cubre a ${esc(nombre(o.por))}`:`Devolución de cambio a ${esc(nombre(o.por))}`;
    const av=id&&x.avisos.find(a=>a.id===id); if(av) sub+=(sub?' · ':'')+`Ojo: ${esc(av.motivo)}`;
    return cab+`<li class="slot${!id?' vac':''}${id===me?' me':''}">${id?avat(id):'<span class="avt va">?</span>'}<span class="t">${id?esc(nombre(id)):'Por cubrir'}${sub?`<span class="sub">${sub}</span>`:''}</span>${id===me?'<em>Tú</em>':id?botonesCt(id):''}</li>`;
  }).join('')+`</ol>`;
  const pend=S.data.cambios.filter(c=>c.tipo!=='imaginaria'&&(c.estado==='pendiente'||c.estado==='espera')&&!c.anulado&&(c.fecha===d||c.vuelta===d));
  pend.forEach(c=>{ h+=c.estado==='espera'
    ? `<p class="note warn" style="margin-bottom:10px">Cambio firmado en espera: ${esc(nombre(c.de))} y ${esc(nombre(c.a))} (${fmt(c.fecha)}${c.vuelta?' ↔ '+fmt(c.vuelta):''}). ${esc(c.esperaTxt||'')}.</p>`
    : `<p class="note" style="margin-bottom:10px">Cambio pendiente de firma: ${esc(nombre(c.de))} pide a ${esc(nombre(c.a))} la guardia del ${fmt(c.fecha)}${c.vuelta?' (devolución el '+fmt(c.vuelta)+')':''}.</p>`; });
  { const so=(S.data.sorteos||{})[d], prop=S.data.yo.propietario&&S.data.master, mio=x.fin.includes(me);
    if(so) h+=`<div class="block"><h4>Turnos sorteados</h4><ol class="sorteo">${so.orden.map((id,i)=>`<li${id===me?' class="me"':''}><b>${i+1}º</b> ${esc(nombre(id))}</li>`).join('')}</ol><p class="small muted">Sorteado por ${esc(nombre(so.autor))}.</p></div>`;
    else if(fun('sorteo')&&!x.sobra&&((mio&&d===hoy)||prop)) h+=`<div class="block"><h4>Sorteo de turnos</h4><p class="small muted">Reparte al azar 1º, 2º, 3º y 4º entre los que están de guardia. Solo se puede hacer una vez.</p><div class="row"><button class="btn pri" data-act="sortear" data-arg="${d}">🎲 Sortear turnos</button></div></div>`; }
  if((x.nucleo||[]).length) h+=`<p class="small" style="margin:0 0 10px;padding:6px 10px;border-radius:12px;background:var(--nub);color:var(--nut)"><b>Núcleo de reacción (localizada):</b> ${x.nucleo.map((id,i)=>{ const o=(x.nucleoOrigen||[])[i], mo=S.motor.motivoNoNucleo(id,d); return `<span${id===me?' style="font-weight:700;text-decoration:underline"':''}>${esc(nombre(id))}${o?` (cambio con ${esc(nombre(o.por))})`:''}${mo?` <b style="color:var(--no)">⚠ ${esc(mo)}</b>`:''}</span>`; }).join(', ')}</p>`;
  { const nn=S.motor.nucleoOf(d); if(nn&&nn.lista.length<4) h+=`<p class="note warn" style="margin-bottom:10px">Núcleo de reacción incompleto: faltan ${4-nn.lista.length}. No hay más personas libres ese día${x.xmas?' en la mitad que libra esta semana de Navidad':''}.</p>`; }
  if(x.imaginaria.length) h+=`<p class="small" style="margin:0 0 10px"><b>Imaginaria (alerta):</b> ${x.imaginaria.map((id,i)=>{ const o=(x.imagOrigen||[])[i]; return `<span${id===me?' style="color:var(--accent);font-weight:600"':''}>${esc(nombre(id))}${o?` <span class="muted">(${o.tipo==='cambio'?'cambio con':'devolución a'} ${esc(nombre(o.por))})</span>`:''}</span>`; }).join(', ')}</p>`;
  const pendI=S.data.cambios.filter(c=>c.tipo==='imaginaria'&&c.estado==='pendiente'&&(c.fecha===d||c.vuelta===d));
  pendI.forEach(c=>{ h+=`<p class="note" style="margin-bottom:10px">Cambio de imaginaria pendiente de firma: ${esc(nombre(c.de))} pide a ${esc(nombre(c.a))} la imaginaria del ${fmt(c.fecha)}${c.vuelta?' (devolución el '+fmt(c.vuelta)+')':''}.</p>`; });
  if((S.data.bloqueos||{})[d.slice(0,7)]) h+=`<p class="small" style="margin:0 0 8px">🔒 <b>Mes bloqueado.</b> Este turno no cambia aunque cambie la lista de integrantes. Si alguien no puede, cámbialo a mano.</p>`;
  if(x.editado) h+=`<p class="note" style="margin-bottom:8px"><b>Editado a mano${x.edicion&&x.edicion.autor?' por '+esc(nombre(x.edicion.autor)):''}.</b>${x.edicion&&x.edicion.motivo?' Motivo: '+esc(x.edicion.motivo):''}</p><p class="small muted">Turno automático: ${x.base.filter(id=>id||!x.sobra).map(id=>id?esc(nombre(id)):'por cubrir').join(', ')}.</p>`;
  else if(x.skipped.length) h+=`<p class="small muted">Se saltó a ${x.skipped.map(s=>`${esc(nombre(s.id))} (${esc(s.motivo)})`).join(', ')}; entran los siguientes del orden.</p>`;
  { const nn=notasDe(d), l=Object.keys(nn); if(l.length) h+=`<div class="block"><h4>Cambios de este día</h4>${l.map(id=>`<p class="small" style="white-space:pre-line"><b>${esc(nombre(id))}:</b> ${esc(nn[id].t)}</p>`).join('')}</div>`; }
  h+=actsDe(d).map(a=>`<div class="block"><h4>${esc(a.tipo)} · ${a.desde} a ${a.hasta}</h4>${a.nota?`<p class="small">${esc(a.nota)}</p>`:''}<div class="nm">${a.personas.map(id=>`<span class="pn${id===me?' yo':''}">${esc(nombre(id))}</span>`).join('')}</div></div>`).join('');
  const aus=S.orden.filter(m=>!x.fin.includes(m.id)).map(m=>({m,u:S.motor.unavail(m.id,d)})).filter(z=>z.u);
  if(x.pres.length||aus.length){
    h+=`<div class="block"><h4>Ese día</h4>`;
    for(const p of x.pres) h+=`<p class="small">${esc(nombre(p.miembroId))}: presente / tiro 7–15 h${p.conf?` · <b style="color:var(--warn)">${esc(p.conf)}, no puede hacerlo</b>`:''}</p>`;
    for(const z of aus) h+=`<p class="small muted">${esc(z.m.nombre)}: ${esc(z.u)}</p>`;
    h+=`</div>`;
  }
  if(x.fin.includes(me)&&d>=hoy&&fun('cambios')){ const y=yaPedida(me,d); h+=y?`<p class="note" style="margin-bottom:10px">Ya has pedido a ${esc(nombre(y.a))} que haga esta guardia. Falta que acepte y firme.</p>`:`<button class="acc-f" data-act="cb-ini" data-arg="${S.q}|${d}">${ico('solicitudes')}<span class="grow">Pedir un cambio de guardia</span>${ico('der')}</button>`; }
  if(x.imaginaria.includes(me)&&d>=hoy&&fun('cambiosImag')){
    const ya=S.data.cambios.find(c=>c.tipo==='imaginaria'&&c.estado==='pendiente'&&c.de===me&&c.fecha===d);
    if(ya) h+=`<div class="block"><h4>Cambiar mi imaginaria</h4><p class="note">Ya has pedido a ${esc(nombre(ya.a))} que haga esta imaginaria. Falta que acepte y firme.</p></div>`;
    else {
      const con=S.imCon&&!x.imaginaria.includes(S.imCon)?S.imCon:'';
      const motI=id=>x.imaginaria.includes(id)?'ya está de imaginaria':S.motor.motivoNoImag(id,d)||'';
      let vI='';
      if(con) for(let k=0;k<=91;k++){ const d2=D.add(hoy,k); if(d2===d) continue; if(!S.motor.imagOf(d2).lista.includes(con)) continue;
        const no=S.motor.imagOf(d2).lista.includes(me)?'ya estás de imaginaria ese día':S.motor.motivoNoImag(me,d2)||'';
        vI+=`<option value="${d2}"${no?' disabled':''}>${esc(fmtLong(d2))}${no?' — '+esc(no):''}</option>`; }
      h+=`<div class="block"><h4>Cambiar mi imaginaria</h4><p class="small muted">Cambia tu imaginaria de este día con un compañero, igual que una guardia. No puede quedar de imaginaria quien sale de guardia ese día ni quien está de vacaciones, baja o permiso. Tu compañero tendrá que aceptarlo y firmar.</p>
      <div class="grid2"><label class="f" for="im-con">Compañero<select id="im-con"><option value="">Elige…</option>${S.orden.filter(m=>m.id!==me).map(m=>{ const mo=motI(m.id); return `<option value="${m.id}"${mo?' disabled':m.id===con?' selected':''}>${esc(m.nombre)}${mo?' — '+esc(mo):''}</option>`; }).join('')}</select></label>
      <label class="f" for="im-vuelta">Devolución<select id="im-vuelta"${con?'':' disabled'}><option value="">Sin devolución</option>${vI}</select></label></div>
      ${con?padHtml('firma-imag'):''}
      <div class="row"><button class="btn pri" data-act="im-save" data-arg="${d}"${con?'':' disabled'}>${fun('firma')?'Firmar y enviar solicitud':'Enviar solicitud'}</button></div></div>`;
    }
  }
  if((x.nucleo||[]).includes(me)&&d>=hoy&&fun('cambiosNuc')){
    const ya=S.data.cambios.find(c=>c.tipo==='nucleo'&&c.estado==='pendiente'&&c.de===me&&c.fecha===d);
    if(ya) h+=`<div class="block"><h4>Cambiar mi núcleo de reacción</h4><p class="note">Ya has pedido a ${esc(nombre(ya.a))} que haga este núcleo. Falta que acepte y firme.</p></div>`;
    else { const con=S.nuCon&&!x.nucleo.includes(S.nuCon)?S.nuCon:'';
      h+=`<div class="block"><h4>Cambiar mi núcleo de reacción</h4><p class="small muted">Busca a un compañero que haga tu núcleo de este día. No puede estar de guardia, saliente, de imaginaria ni de vacaciones, baja o permiso. Tendrá que aceptarlo y firmar.</p>
      <label class="f" for="nu-con">Compañero<select id="nu-con"><option value="">Elige…</option>${S.orden.filter(m=>m.id!==me).map(m=>{ const mo=x.nucleo.includes(m.id)?'ya está de núcleo':S.motor.motivoNoNucleo(m.id,d)||''; return `<option value="${m.id}"${mo?' disabled':m.id===con?' selected':''}>${esc(m.nombre)}${mo?' — '+esc(mo):''}</option>`; }).join('')}</select></label>
      ${con?padHtml('firma-nuc'):''}
      <div class="row"><button class="btn pri" data-act="nu-cambio" data-arg="${d}"${con?'':' disabled'}>${fun('firma')?'Firmar y enviar solicitud':'Enviar solicitud'}</button></div></div>`; }
  }
  const mIni=h.length;
  if(op('cambios')&&(x.nucleo||[]).length&&d>=hoy){
    h+=`<div class="block"><h4>Nombrar otro núcleo de reacción</h4><p class="small muted">Como Master puedes cambiar directamente quién hace el núcleo de este día. Se avisa a los dos.</p>
    <div class="grid2"><label class="f" for="mn-de">Deja el núcleo<select id="mn-de"><option value="">Elige…</option>${x.nucleo.map(id=>`<option value="${id}">${esc(nombre(id))}</option>`).join('')}</select></label>
    <label class="f" for="mn-a">Entra al núcleo<select id="mn-a"><option value="">Elige…</option>${S.orden.map(m=>{ const mo=x.nucleo.includes(m.id)?'ya está de núcleo':S.motor.motivoNoNucleo(m.id,d)||''; return `<option value="${m.id}"${mo?' disabled':''}>${esc(m.nombre)}${mo?' — '+esc(mo):''}</option>`; }).join('')}</select></label></div>
    <div class="row"><button class="btn pri" data-act="mn-save" data-arg="${d}">Nombrar núcleo</button></div></div>`;
  }
  if(op('cambios')&&x.imaginaria.length&&d>=hoy){
    h+=`<div class="block"><h4>Nombrar otra imaginaria</h4><p class="small muted">Como Master puedes cambiar directamente quién hace la imaginaria de este día. Se avisa a los dos.</p>
    <div class="grid2"><label class="f" for="mi-de">Deja la imaginaria<select id="mi-de"><option value="">Elige…</option>${x.imaginaria.map(id=>`<option value="${id}">${esc(nombre(id))}</option>`).join('')}</select></label>
    <label class="f" for="mi-a">Entra de imaginaria<select id="mi-a"><option value="">Elige…</option>${S.orden.map(m=>{ const mo=x.imaginaria.includes(m.id)?'ya está de imaginaria':S.motor.motivoNoImag(m.id,d)||''; return `<option value="${m.id}"${mo?' disabled':''}>${esc(m.nombre)}${mo?' — '+esc(mo):''}</option>`; }).join('')}</select></label></div>
    <div class="row"><button class="btn pri" data-act="mi-save" data-arg="${d}">Nombrar imaginaria</button></div></div>`;
  }
  { const pE=op('editar')&&fun('edicion'), pC=op('coberturas')&&fun('coberturas')&&!x.sobra; if(pE||pC){
    const cs=(S.data.coberturas||[]).filter(c=>c.fecha===d);
    if(pC) cs.forEach(c=>{ h+=`<p class="note" style="margin-bottom:8px"><b>${esc(nombre(c.cubre))}</b> entró de imaginaria a cubrir a <b>${esc(nombre(c.ausente))}</b>.${c.motivo?' Motivo: '+esc(c.motivo):''} <button class="btn sm ghost" data-act="cob-del" data-arg="${c.id}">Deshacer</button></p>`; });
    const imag=(dia(D.add(d,1))||{fin:[]}).fin.filter(id=>id&&!x.fin.includes(id));
    const otros=S.orden.filter(m=>!x.fin.includes(m.id)&&!imag.includes(m.id));
    const optC=m=>{ const u=S.motor.unavail(m.id,d); return `<option value="${m.id}"${u?' disabled':''}>${esc(m.nombre)}${u?' — '+esc(u):''}</option>`; };
    if(pC) h+=`<div class="block"><h4>Entra la imaginaria a cubrir una ausencia</h4><p class="small muted">Marca quién falta y quién de la imaginaria entra a cubrirle. Quien cubre ya no hace su siguiente guardia y el cuadrante se reordena desde ahí. Se avisa a los dos.</p>
    <div class="grid2"><label class="f" for="cob-a">Falta<select id="cob-a"><option value="">Elige quién falta…</option>${x.fin.filter(Boolean).map(id=>`<option value="${id}">${esc(nombre(id))}</option>`).join('')}</select></label>
    <label class="f" for="cob-c">Entra a cubrir<select id="cob-c"><option value="">Elige quién entra…</option><optgroup label="Imaginaria de este día">${imag.map(id=>optC(S.byId[id])).join('')}</optgroup><optgroup label="Otros">${otros.map(optC).join('')}</optgroup></select></label>
    <label class="f" for="cob-m" style="grid-column:1/-1">Motivo de la ausencia<input id="cob-m" maxlength="300" placeholder="Ej.: baja médica, urgencia familiar…"></label></div>
    <div class="row"><button class="btn pri" data-act="cob-add" data-arg="${d}">Registrar cobertura</button></div></div>`;
    if(pE) h+=`<div class="block"><h4>Editar este día</h4><div class="grid2">`+x.base.map((_,i)=>{ const cu0=j=>(S.data.ed[d]?(S.data.ed[d].miembros||[])[j]:x.base[j])||'', cur=cu0(i), pt=x.franjas[0].ids.length||1, k=Math.floor(i/pt); if(x.sobra&&!cur){ let u=-1; for(let j=0;j<pt;j++) if(cu0(k*pt+j)) u=j; if(i%pt>u+1&&x.sobra[i]) return ''; } return `<label class="f" for="ed-${i}">${x.franjas.length>1?`${x.franjas[k].n} ${i%pt+1}`:`Puesto ${i+1}`}<select id="ed-${i}"><option value="">Por cubrir</option>${opciones(d,cur)}</select></label>`; }).join('')+`</div>
    <label class="f" for="ed-mot" style="margin-top:8px">Motivo del cambio y por qué (obligatorio)<textarea id="ed-mot" rows="2" maxlength="300" placeholder="Ej.: entra Soler porque Robles tiene juicio ese día">${esc(x.edicion&&x.edicion.motivo||'')}</textarea></label>
    <p class="small muted">El motivo queda como nota en el cuadrante y en el Excel, y se avisa a quien entra o sale. Los cambios de guardia de los integrantes se aplican encima de esta edición.</p>
    <div class="row"><button class="btn pri" data-act="ed-save" data-arg="${d}">Guardar día</button>${x.editado?`<button class="btn" data-act="ed-reset" data-arg="${d}">Volver al automático</button>`:''}</div></div>`;
  } }
  if(h.length>mIni) h=h.slice(0,mIni)+'<p class="mhead">Solo Masters</p>'+h.slice(mIni);
  if(fun('notas')) h+=`<div class="block"><h4>Mi nota</h4><label class="f" for="nota-${d}">Solo la ves tú<input id="nota-${d}" maxlength="80" value="${esc(E.notas[d]||'')}" placeholder="Dentista, cumpleaños"></label><div class="row"><button class="btn" data-act="nota-save" data-arg="${d}">Guardar nota</button></div></div>`;
  return h;
}
// ---------- firma táctil ----------
// Los trazos se guardan en S.firmas para que no se pierdan cuando la pantalla se actualiza
function padHtml(id){ return !fun('firma')?'':`<div class="firma"><canvas class="padf" id="${id}" width="600" height="220" aria-label="Recuadro para firmar"></canvas><div class="row" style="justify-content:space-between;align-items:center"><span class="small muted">Firma con el dedo dentro del recuadro</span><button class="btn sm ghost" data-act="firma-borrar" data-arg="${id}">Borrar</button></div></div>`; }
function pintarPads(){ document.querySelectorAll('canvas.padf').forEach(c=>{ const ctx=c.getContext&&c.getContext('2d'); if(!ctx) return; ctx.fillStyle='#ffffff'; ctx.fillRect(0,0,c.width,c.height); ctx.strokeStyle='#14201a'; ctx.lineWidth=4; ctx.lineCap='round'; ctx.lineJoin='round'; (S.firmas[c.id]||[]).forEach(tr=>{ ctx.beginPath(); tr.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1])); if(tr.length===1) ctx.lineTo(tr[0][0]+0.1,tr[0][1]); ctx.stroke(); }); }); }
function puntoPad(c,e){ const r=c.getBoundingClientRect(); return [Math.round((e.clientX-r.left)*c.width/(r.width||1)),Math.round((e.clientY-r.top)*c.height/(r.height||1))]; }
let trazo=null;
document.addEventListener('pointerdown',e=>{ const c=e.target.closest&&e.target.closest('canvas.padf'); if(!c) return; e.preventDefault(); try{ c.setPointerCapture(e.pointerId); }catch(_){} trazo={c,pts:[puntoPad(c,e)]}; (S.firmas[c.id]=S.firmas[c.id]||[]).push(trazo.pts); pintarPads(); });
document.addEventListener('pointermove',e=>{ if(!trazo) return; e.preventDefault(); trazo.pts.push(puntoPad(trazo.c,e)); const ctx=trazo.c.getContext('2d'); if(ctx){ const p=trazo.pts, n=p.length; ctx.beginPath(); ctx.moveTo(p[n-2][0],p[n-2][1]); ctx.lineTo(p[n-1][0],p[n-1][1]); ctx.stroke(); } });
document.addEventListener('pointerup',()=>{ trazo=null; }); document.addEventListener('pointercancel',()=>{ trazo=null; });
function firmaDe(id){
  if(!fun('firma')) return 'no';
  const tr=S.firmas[id]||[]; const puntos=tr.reduce((n,t)=>n+t.length,0); if(puntos<8) return null;
  const c=document.getElementById(id); if(!c||!c.toDataURL) return null; pintarPads();
  let u=c.toDataURL('image/png'); if(u.length>45000) u=c.toDataURL('image/jpeg',0.6);
  if(u.length>45000){ const k=document.createElement('canvas'); k.width=300; k.height=110; const x=k.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,300,110); x.drawImage(c,0,0,300,110); u=k.toDataURL('image/jpeg',0.6); }
  return u;
}
// ---------- mis guardias ----------
const fest=()=>S.data.config.festivos||[], habil=d=>finHabil(d,1,fest());
function habilesTxt(de,ha){ const n=diasHabiles(de,ha,S.data.config.festivos||[]); return n+' día'+(n===1?'':'s')+' hábil'+(n===1?'':'es'); }
function swapText(s,me){ return (s.tipo==='imaginaria'?'<span class="muted">Imaginaria · </span>':s.tipo==='nucleo'?'<span class="muted">Núcleo de reacción · </span>':'')+swapText0(s,me); }
function swapText0(s,me){
  const de=esc(nombre(s.de)), a=esc(nombre(s.a));
  if(me===s.de) return `Cedes el <b>${fmt(s.fecha)}</b> a ${a}${s.vuelta?` · tú entras el <b>${fmt(s.vuelta)}</b> por él/ella`:''}`;
  if(me===s.a) return `${de} te cede el <b>${fmt(s.fecha)}</b>${s.vuelta?` · entra el <b>${fmt(s.vuelta)}</b> por ti`:''}`;
  return `${de} → ${a} el <b>${fmt(s.fecha)}</b>${s.vuelta?` · devolución el <b>${fmt(s.vuelta)}</b>`:''}`;
}
const tieneDoc=id=>(E.docs||[]).some(x=>x.id===id);
function pdfBtn(s){ return s&&tieneDoc(s.id)?`<button class="btn sm" data-act="pdf" data-arg="${s.id}">PDF</button>`:''; }
// ---------- documentos ----------
const docFil=()=>S.docF||(S.docF={d:D.add(E.hoy,-30),h:D.add(E.hoy,60),k:''});
const docsVer=()=>{ const f=docFil(), en=d=>d>=f.d&&d<=f.h; return (E.docs||[]).filter(x=>(!f.k||x.k===f.k)&&(x.k==='cambio'?en(x.f)||en(x.h):x.f<=f.h&&x.h>=f.d)); };
function secDocs(){ const f=docFil(), l=docsVer(), n=l.length; return `<section class="sec"><h3>Descargar documentos</h3><p class="muted">Elige las fechas y descárgalos todos juntos en un PDF, o de uno en uno.</p><div class="grid2 doc-f"><label class="f" for="doc-d">Desde<input type="date" id="doc-d" value="${f.d}"></label><label class="f" for="doc-h">Hasta<input type="date" id="doc-h" value="${f.h}"></label><label class="f" for="doc-k" style="grid-column:1/-1">Qué documentos<select id="doc-k">${[['','Todos'],['cambio','Cambios'],['solicitud','Vacaciones y permisos']].map(x=>`<option value="${x[0]}"${f.k===x[0]?' selected':''}>${x[1]}</option>`).join('')}</select></label></div>
  ${n?`<div class="row"><button class="btn pri" data-act="doc-todos">${n===1?'Descargar el documento':`Descargar los ${n} en un PDF`}</button></div><ul class="list avs" style="margin-top:12px">${l.map(x=>`<li class="li"><div class="grow"><b>${esc(x.t)}</b> <span class="rol">${esc(x.e)}</span><div>${esc(x.p)}</div><div class="small muted">${fmt(x.f)}${x.h!==x.f?(x.k==='cambio'?' y ':' – ')+fmt(x.h):''} ${x.h.slice(0,4)}</div></div><button class="btn sm" data-act="pdf" data-arg="${esc(x.id)}" aria-label="Descargar PDF: ${esc(x.t+', '+x.p+', '+fmt(x.f))}">PDF</button></li>`).join('')}</ul>`:'<p class="muted" style="margin-top:12px">No hay documentos en esas fechas.</p>'}</section>`+(E.drive?secDrive():''); }
function secDrive(){ const v=E.drive; if(v.activa) return `<section class="sec"><h3>Copia en tu Google Drive</h3><p><b>Conectado.</b> Cada documento nuevo se guarda también en tu Drive, en la carpeta «Guardias - Documentos firmados».</p>${v.pend?`<p class="note warn">${v.pend===1?'Falta 1 documento':'Faltan '+v.pend+' documentos'} por copiar. La app lo reintenta sola cada día.</p>`:''}<div class="row">${v.pend?'<button class="btn pri" data-act="dr-subir">Copiar ahora</button>':''}<button class="btn danger" data-act="dr-quitar">${S.confirmDr?'¿Desconectar?':'Desconectar'}</button></div></section>`;
  return `<section class="sec"><h3>Conectar tu Google Drive</h3><p class="muted">Solo tú ves esta parte. Se hace una vez y es más cómodo en el ordenador. Usa la cuenta de Google donde están los documentos antiguos.</p>${S.drCod?`<ol class="pasos-l"><li>Copia el código. Es privado: no lo compartas.<div class="row"><button class="btn" data-act="dr-copiar">Copiar el código</button></div></li><li>Abre <a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener">un proyecto nuevo de Google</a>, borra lo que haya, pega el código y guarda.</li><li>Arriba, elige la función <b>permiso</b> y pulsa <b>Ejecutar</b>. Acepta el permiso de Drive. Si Google dice que no ha verificado la aplicación, es porque es tuya: <b>Configuración avanzada</b> y continúa.</li><li>Pulsa <b>Implementar</b>, <b>Nueva implementación</b> y elige <b>Aplicación web</b>. En «Ejecutar como», <b>Yo</b>. En «Quién tiene acceso», <b>Cualquier usuario</b>. Vuelve a pulsar <b>Implementar</b>.</li><li>Copia la dirección que termina en <b>/exec</b> y pégala aquí.<label class="f" for="dr-url" style="margin-top:8px">Dirección de la aplicación web<input type="url" id="dr-url" autocomplete="off" placeholder="https://script.google.com/macros/s/…/exec"></label><div class="row"><button class="btn pri" data-act="dr-conectar">Conectar</button></div></li></ol>`:'<div class="row"><button class="btn pri" data-act="dr-preparar">Empezar</button></div>'}</section>`; }
function estadoCambio(s){ if(s.anulado) return s.anuladoPor==='auto'?'Anulado automáticamente':'Anulado por un Master'; if(s.estado==='aceptado') return 'Aceptado; faltan las demás firmas del cambio'; if(s.estado==='espera') return 'Firmado, en espera: '+(s.esperaTxt||'pendiente de cambiar otra guardia'); if(s.enlace&&s.estado==='firmado') return 'Firmado · cambio triple'; return ({firmado:s.autor==='auto'?'Relevo automático por ausencia u otro servicio':s.autor===s.de?'Firmado por los dos':'Hecho por un Master',rechazado:'Rechazado',cancelado:'Cancelado'})[s.estado]||s.estado; }
// Secciones de solicitudes (se usan en «Mis guardias» o en la pestaña «Solicitudes»)
function secCambios(me,hoy,conPedir){ let h='';
    const rec=recibidas(), env=S.data.cambios.filter(c=>(c.estado==='pendiente'||c.estado==='aceptado')&&(c.grupo?c.autor===me:c.de===me));
    if(rec.length||env.length){
      h+=`<section class="sec"><h3>${conPedir?'Pendientes de firma':'Solicitudes de cambio'}</h3>`;
      rec.forEach(c=>{ const tp=c.tipo==='imaginaria'?'imaginaria':c.tipo==='nucleo'?'núcleo de reacción':'guardia', gu=c.grupo?S.data.cambios.find(x=>x.id===c.grupo):null;
        const serv=c.tipo==='nucleo'?'el núcleo de reacción':'la imaginaria';
        const txt=c.grupo&&c.tipo!=='guardia'?`<b>${esc(nombre(c.autor))}</b> te pide que hagas ${serv} del <b>${esc(fmtLong(c.fecha))}</b> en lugar de ${esc(nombre(c.de))}. Es necesario para su cambio de guardia${gu?' con '+esc(nombre(gu.a))+' del '+fmt(gu.fecha):''}; el cambio solo se hará si firman todos.`
          :`<b>${esc(nombre(c.de))}</b> te pide que hagas su ${tp} del <b>${esc(fmtLong(c.fecha))}</b>${c.vuelta?` y a cambio hará la tuya del <b>${esc(fmtLong(c.vuelta))}</b>`:', sin devolución'}.${c.grupo?' Incluye '+S.data.cambios.filter(x=>x.grupo===c.grupo&&x.tipo!=='guardia').map(x=>'que '+(x.a===yoId()?'tú hagas':esc(nombre(x.a))+' haga')+(x.tipo==='nucleo'?' el núcleo de reacción del ':' la imaginaria del ')+fmt(x.fecha)+(x.de===yoId()?' que te tocaría a ti':' en lugar de '+esc(nombre(x.de)))).join(' y ')+'. Solo se hará si firman todos.':''}`;
        h+=`<div class="block"><p>${txt}</p>${c.esperaTxt?`<p class="note warn">Si lo aceptas, quedará en espera: ${esc(c.esperaTxt)}.</p>`:''}${padHtml('firma-'+c.id)}<div class="row"><button class="btn pri" data-act="sw-aceptar" data-arg="${c.id}">${fun('firma')?'Aceptar y firmar':'Aceptar'}</button><button class="btn danger" data-act="sw-rechazar" data-arg="${c.id}">Rechazar</button></div></div>`; });
      env.forEach(c=>{ const parte=c.grupo&&c.tipo!=='guardia';
        h+=`<div class="li"><div class="grow">${parte?`${c.a===me?'<b>Tú</b> harás':`Has pedido a <b>${esc(nombre(c.a))}</b> que haga`} ${c.tipo==='nucleo'?'el núcleo de reacción':'la imaginaria'} del <b>${fmt(c.fecha)}</b> en lugar de ${c.de===me?'ti':esc(nombre(c.de))}`:`Has pedido a <b>${esc(nombre(c.a))}</b> tu ${c.tipo==='imaginaria'?'imaginaria':c.tipo==='nucleo'?'núcleo de reacción':'guardia'} del <b>${fmt(c.fecha)}</b>${c.vuelta?` (devolución el ${fmt(c.vuelta)})`:''}`}. <span class="muted">${c.estado==='aceptado'?'Ya ha firmado; faltan las demás firmas.':'Esperando su firma.'}</span></div>${parte?'':`<button class="btn sm ghost" data-act="sw-cancelar" data-arg="${c.id}">Cancelar</button>`}</div>`; });
      h+=`</section>`;
    }
    const mios=S.data.cambios.filter(s=>(s.de===me||s.a===me)&&s.estado!=='pendiente'&&maxS(s.fecha,s.vuelta||'')>=D.add(hoy,-30)).slice(-20).reverse();
    h+=`<section class="sec"><h3>Mis cambios</h3>`+(mios.length?`<ul class="list">`+mios.map(s=>`<li class="li"><div class="grow">${swapText(s,me)}<div class="small ${s.estado==='espera'?'':'muted'}"${s.estado==='espera'?' style="color:var(--warn)"':''}>${esc(estadoCambio(s))}</div></div>${pdfBtn(s)}${s.estado==='espera'?`<button class="btn sm ghost" data-act="sw-cancelar" data-arg="${s.id}">Cancelar</button>`:''}</li>`).join('')+`</ul>`:`<p class="muted">No tienes cambios de guardia.</p>`)+`</section>`;
  return h; }
function secPedirInc(me,hoy){ let h='';
    const misInc=S.data.inc.filter(i=>i.miembroId===me&&(i.hasta||i.desde)>=D.add(hoy,-30)).sort((a,b)=>b.desde.localeCompare(a.desde));
    if(!S.vac&&!misInc.length) return ''; h+=`<section class="sec" id="vac"><h3>${S.vac?'Pedir vacaciones o permiso':'Mis vacaciones y permisos'}</h3>`; if(S.vac) h+=`<p class="muted">La solicitud llega a los Masters. Hasta que la aprueben, no cambia el cuadrante.</p>
    <div class="grid2"><label class="f" for="sol-t">Tipo<select id="sol-t"><option value="vacaciones">Vacaciones</option><option value="permiso">Permiso</option></select></label>${subSelect('sol-s')}
    <label class="f" for="sol-d">Desde<input type="date" id="sol-d" value="${habil(hoy)}"></label><label class="f" for="sol-k">Días hábiles<input type="number" id="sol-k" min="1" max="60" inputmode="numeric" value="1"></label><label class="f" for="sol-h">Hasta<input type="date" id="sol-h"></label><p class="small muted" id="sol-hab" style="grid-column:1/-1;margin:0"></p>
    <label class="f" for="sol-n" style="grid-column:1/-1">Nota (opcional)<input id="sol-n" autocomplete="off"></label></div>
    <div class="row" style="margin-top:10px"><button class="btn pri" data-act="sol-enviar">Enviar solicitud</button><button class="btn" data-act="ir-vac">Cerrar</button></div>`;
    if(misInc.length) h+=`<ul class="list" style="margin-top:12px">`+misInc.map(i=>`<li class="li"><div class="grow"><b>${esc(nomInc(i))}</b> · ${i.hasta&&i.hasta!==i.desde?`${fmt(i.desde)} – ${fmt(i.hasta)}`:fmt(i.desde)}${i.tipo==='vacaciones'?` <span class="muted">(${habilesTxt(i.desde,i.hasta||i.desde)})</span>`:''}<div class="small ${i.estado==='rechazada'?'':'muted'}" ${i.estado==='rechazada'?'style="color:var(--danger)"':i.estado==='aprobada'?'style="color:var(--accent)"':''}>${({pendiente:'Pendiente de aprobar',aprobada:'Aprobada',rechazada:'Rechazada',cancelada:'Cancelada'})[i.estado]||i.estado}</div></div>${pdfBtn(i)}${i.estado==='pendiente'?`<button class="btn sm ghost" data-act="sol-cancelar" data-arg="${i.id}">Cancelar</button>`:''}</li>`).join('')+`</ul>`;
    h+=`</section>`;
  return h; }
function viewSolicitudes(){
  const me=yoId(), hoy=S.data.hoy, M=S.data.master; let h=chips();
  if(M&&op('aprobar')){ const pi=pendientesInc();
    h+=`<section class="sec"><h3>Por aprobar</h3>`+(pi.length?`<ul class="list">`+pi.map(i=>`<li class="li"><div class="grow"><b>${esc(nombre(i.miembroId))}</b> pide ${esc(nomInc(i).toLowerCase())}: <b>${i.hasta&&i.hasta!==i.desde?`${fmt(i.desde)} – ${fmt(i.hasta)}`:fmtLong(i.desde)}</b>${i.nota?`<div class="small muted">${esc(i.nota)}</div>`:''}</div><button class="btn sm pri" data-act="inc-aprobar" data-arg="${i.id}">Aprobar</button><button class="btn sm danger" data-act="inc-rechazar" data-arg="${i.id}">Rechazar</button></li>`).join('')+`</ul>`:`<p class="muted">No hay vacaciones ni permisos pendientes de aprobar.</p>`);
    const pe=S.data.cambios.filter(c=>c.estado==='espera'&&!c.anulado), pc=S.data.cambios.filter(c=>c.estado==='pendiente');
    if(pe.length) h+=`<p class="mhead">Cambios firmados en espera de resolver un solape</p><ul class="list">`+pe.map(c=>`<li class="li"><div class="grow">${swapText(c,null)}<div class="small" style="color:var(--warn)">${esc(c.esperaTxt||'')}</div></div>${pdfBtn(c)}<button class="btn sm ghost" data-act="sw-cancelar" data-arg="${c.id}">Cancelar</button></li>`).join('')+`</ul>`;
    if(pc.length) h+=`<p class="mhead">Cambios esperando la firma del compañero</p><ul class="list">`+pc.map(c=>`<li class="li"><div class="grow">${swapText(c,null)}</div><button class="btn sm ghost" data-act="sw-cancelar" data-arg="${c.id}">Cancelar</button></li>`).join('')+`</ul>`;
    h+=`</section>`;
  }
  if(enCuad(me)){
    h+=`<div class="acr dos">${fun('cambios')?`<button data-act="cb-ini">${ico('solicitudes')}Pedir un cambio</button>`:''}${fun('solicitudes')?`<button data-act="ir-vac" aria-pressed="${S.vac}">${ico('sol')}Vacaciones o permiso</button>`:''}</div>`+(S.vac&&fun('solicitudes')?secPedirInc(me,hoy):'')+secCambios(me,hoy,true)+(!S.vac&&fun('solicitudes')?secPedirInc(me,hoy):'');
  } else if(!M) h+=`<section class="sec"><p class="note">No estás en el cuadrante, así que no puedes hacer solicitudes.</p></section>`;
  if((E.docs||[]).length) h+=`<div class="ind"><button data-act="doc-ir">${ico('baja')}<span class="grow">Documentos en PDF</span><span class="val">${E.docs.length}</span>${ico('der')}</button></div>`;
  return h;
}
// ---------- mis guardias ----------
const LETRA={Guardia:'G',Mañana:'M',Tarde:'T',Noche:'N',Día:'D'};
function serv(id,d){ const o=[]; let hay=false, i=null;
  for(const c of E.cuadrantes){ if(!i) i=c.d.inc.find(z=>z.miembroId===id&&z.estado==='aprobada'&&z.tipo!=='presente'&&z.desde<=d&&d<=(z.hasta||z.desde)); const m=mo(c), x=m.dia(d); if(!x) continue; if(m.ordenDe(d).includes(id)) hay=true;
    x.franjas.forEach((f,k)=>{ const j=f.ids.indexOf(id); if(j>=0){ const or=x.origen[f.desde+j]; o.push({k:LETRA[f.n],l:f.n,c:f.n,ho:f.de+' a '+f.a,h:f.h,q:c.nombre,qi:c.id,co:f.ids.filter(z=>z&&z!==id),or:c.d.funciones.marcas!==false?or:null,xm:x.xmas}); } });
    if(x.imaginaria.includes(id)) o.push({k:'I',l:'Imaginaria',c:'Imag.',q:c.nombre,qi:c.id}); if((x.nucleo||[]).includes(id)) o.push({k:'Q',l:'Núcleo',c:'Núcleo',q:c.nombre,qi:c.id}); const a=m.dia(D.add(d,-1)); if(a&&a.franjas.some(f=>f.h===24&&f.ids.includes(id))) o.push({k:'R',l:'Saliente',c:'Sale',q:c.nombre}); if(c.d.inc.some(z=>z.miembroId===id&&z.estado==='aprobada'&&z.tipo==='presente'&&z.desde<=d&&d<=(z.hasta||z.desde))&&!o.some(z=>z.pr)) o.push({k:'A',l:'Presente / tiro',c:'Tiro',ho:'07:00 a 15:00',pr:1}); }
  if(i){ const e=etiquetaInc(i), n=i.subtipo&&PERMISOS[i.subtipo]?PERMISOS[i.subtipo].n:e.n; o.unshift({k:i.tipo==='vacaciones'?'V':'P',l:n,c:n.length>7?(i.tipo==='vacaciones'?'Vacac.':i.tipo==='permiso'&&!i.subtipo?'Perm.':e.l):n}); hay=true; }
  if(i) for(let k=o.length-1;k>=0;k--) if(o[k].pr) o.splice(k,1);
  for(const a of actsDe(d,null)) if(a.personas.includes(id)) o.push({k:'A',l:a.tipo,c:a.tipo.length>7?a.tipo.slice(0,5)+'.':a.tipo,ho:a.desde+' a '+a.hasta}); return o.length?o:hay?[{k:'L',l:'Libre',c:'Libre'}]:[]; }
function viewMis(){
  const yo=E.yo.id, hoy=E.hoy, g=[...new Set(E.cuadrantes.filter(c=>c.nivel!=='integrante').flatMap(c=>c.d.personas.filter(p=>p.orden!=null).map(p=>p.id)))]; if(soyDe()&&!g.includes(yo)) g.unshift(yo); if(!g.includes(S.quien)) S.quien=soyDe()?yo:g[0]; const id=S.quien, [y,m2]=S.month.split('-').map(Number);
  let h=(`<div class="cab"><button class="rd" data-act="prev" aria-label="Mes anterior">‹</button><h2>${MESES[m2-1]} ${y}</h2>${S.month!==hoy.slice(0,7)?'<button class="bt" data-act="hoy">Hoy</button>':''}<button class="rd" data-act="next" aria-label="Mes siguiente">›</button></div>`);
  if(g.length>1) h+=`<label class="f" for="quien" style="max-width:340px;margin-bottom:12px">Calendario de<select id="quien">${g.map(z=>`<option value="${z}"${z===id?' selected':''}>${esc(E.nombres[z])}${z===yo?' (tú)':''}</option>`).join('')}</select></label>`;
  { const i0=S.month+'-01', ini=D.add(i0,-((D.dow(i0)+6)%7)), T={g:0,h:0,f:0,l:0}; h+=`<div class="cal"><div class="sem">${['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(x=>`<span>${x}</span>`).join('')}</div>`;
    for(let w=0;w<6;w++){ if(w>3&&D.add(ini,w*7).slice(0,7)!==S.month) break; h+='<div class="fila">'; for(let k=0;k<7;k++){ const d=D.add(ini,w*7+k), en=d.slice(0,7)===S.month, s=serv(id,d), n=id===yo&&fun('notas')&&E.notas[d]; if(en){ const z=s.filter(q=>q.h); if(z.length){ T.g+=z.length; T.f+=k>4?1:0; z.forEach(q=>T.h+=q.h); } else if(s[0]&&s[0].k==='L') T.l++; }
        h+=`<button class="c${k>4?' fs':''}${en?'':' o'}${d===hoy?' hoy':''}${d===S.sheetDate?' sel':''}" data-act="open" data-arg="${d}" aria-label="${esc(fmtLong(d)+': '+(s.map(z=>z.l).join(', ')||'sin cuadrante'))}"><b>${+d.slice(8)}</b>${s.slice(0,3).map(z=>`<span class="k k${z.k}${z.or?' mc':''}"><span class="la">${esc(z.l)}</span><span class="co">${esc(z.c)}</span>${z.ho?`<span class="hh">${z.ho}</span>`:''}</span>`).join('')}${n?`<span class="nt">${esc(n)}</span>`:''}</button>`; } h+='</div>'; }
    h+=`</div><div class="tot"><div><b>${T.g}</b><span>servicios</span></div><div><b>${T.h}</b><span>horas</span></div><div><b>${T.f}</b><span>en fin de semana</span></div><div><b>${T.l}</b><span>días libres</span></div></div>`; }
  if(soyDe()&&fun('calendario')&&id===yo) h+=`<section class="sec"><h3>En el calendario de tu móvil o PC</h3><p class="muted">Te suscribes una vez y los cambios llegan solos. Pueden tardar unas horas: el ritmo lo marca tu calendario.</p>${S.cal?enlacesCal():'<button class="btn pri" data-act="cal-ver">Conectar mi calendario</button>'}</section>`;
  if(id!==yo) h+=`<h2 class="tit">Lo que viene</h2>`+linea(proximos(id,hoy,190)); return h;
}
function enlacesCal(){ const u=CONFIG.api+'?c='+S.cal, w=u.replace(/^https?:/,'webcal:'); return `<div class="row"><a class="btn pri" href="${esc(w)}">iPhone, iPad o Mac</a><a class="btn" href="https://calendar.google.com/calendar/r?cid=${encodeURIComponent(w)}" target="_blank" rel="noopener">Google Calendar</a><a class="btn" href="https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(u)}&name=Mis%20guardias" target="_blank" rel="noopener">Outlook</a><button class="btn" data-act="cal-copiar">Copiar enlace</button></div><p class="small muted" style="margin-top:10px">En Android, Google Calendar solo deja añadirlo desde el navegador del PC. El enlace es privado: quien lo tenga ve tus guardias. <button class="btn sm ghost" data-act="cal-nuevo">Anular este enlace y crear otro</button></p>`; }
function secContacto(){ const yo=S.data.yo, hay=!!(yo.email||yo.telefono), ed=S.ctMio||!hay;
  let h=`<section class="sec" id="contacto"><h3>Mis datos de contacto</h3><p class="muted">${fun('contactos')?'Los ven los compañeros de tus cuadrantes, si lo dejas marcado, y siempre los Masters.':'En este cuadrante solo los ven los Masters.'}</p>`;
  if(ed) h+=`<div class="grid2"><label class="f" for="mi-tel">Teléfono<input type="tel" id="mi-tel" value="${esc(yo.telefono||'')}" autocomplete="tel"></label><label class="f" for="mi-email">Correo electrónico<input type="email" id="mi-email" value="${esc(yo.email||'')}" autocomplete="email"></label></div><label class="pm-f"><input type="checkbox" id="mi-vis"${yo.visible?' checked':''}><span class="grow">Mis compañeros de cuadrante pueden verlos</span></label><div class="row"><button class="btn pri" data-act="email-save">Guardar</button>${hay?'<button class="btn ghost" data-act="ct-mio">Cancelar</button>':''}</div>`;
  else h+=`<div class="li"><div class="grow"><div>${yo.telefono?esc(yo.telefono):'<span class="muted">Sin teléfono</span>'}</div><div>${yo.email?esc(yo.email):'<span class="muted">Sin correo</span>'}</div><div class="small muted">${yo.visible?'Visible para tus compañeros':'Oculto para tus compañeros'}</div></div><button class="btn sm" data-act="ct-mio">Editar</button></div>`; return h+'</section>'; }
// ---------- notificaciones ----------
const iOS=/iPhone|iPad/.test(UA)||(/Macintosh/.test(UA)&&navigator.maxTouchPoints>1), pushVa='serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window;
const pushSub=async()=>pushVa?(await navigator.serviceWorker.ready).pushManager.getSubscription():null;
async function pushMirar(){ if(!pushVa||S.pushVisto===S.token||!S.token) return; S.pushVisto=S.token; try{ let s=await pushSub(); if(s&&!S.sin&&s.options&&s.options.applicationServerKey&&btoa(String.fromCharCode(...new Uint8Array(s.options.applicationServerKey))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')!==(E.push||{}).clave){ await s.unsubscribe(); s=null; } if(s&&Notification.permission==='granted'&&!S.sin) await api('pushAlta',{sub:s.toJSON()}); S.pushOn=!!s&&Notification.permission==='granted'; }catch(_){ S.pushOn=false; } rerender(); }
const pushHay=()=>E.push&&E.push.clave&&fun('push');
function secPush(){ if(!E.push||!E.push.clave) return ''; let h='<section class="sec" id="push"><h3>Notificaciones en este dispositivo</h3>';
  if(!fun('push')) return h+'<p class="muted">Están desactivadas en este cuadrante.</p></section>';
  if(!pushVa) return h+(iOS&&!instalada?'<p>En el iPhone solo funcionan con la app instalada. En Safari, toca <b>Compartir</b> y luego <b>Añadir a pantalla de inicio</b>. Ábrela desde el icono, entra con tu PIN y vuelve aquí.</p>':'<p>Este navegador no admite notificaciones. Prueba a actualizarlo o a instalar la app.</p>')+'</section>';
  if(Notification.permission==='denied') return h+`<p>Las tienes bloqueadas. ${iOS?'Ve a <b>Ajustes, Notificaciones, Guardias</b> y permítelas.':'Permítelas en los ajustes del navegador para esta página.'}</p></section>`;
  if(!S.pushOn) return h+'<p class="muted">Te llegarán aunque la app esté cerrada: cambios por firmar, peticiones, cambios en tus guardias y un recordatorio la tarde anterior.</p><button class="btn pri" data-act="push-on">Activar notificaciones</button></section>';
  const P=E.push.prefs||{}; h+=[['cambios','Cambios de guardia','Cuando te piden uno, lo firman, lo rechazan o se anula'],['peticiones','Vacaciones y permisos','Por aprobar y ya resueltos'],['cuadrante','Cambios en mis servicios','Te ponen, te quitan o te convocan'],['recordatorio','Recordatorio','A las 20:00 del día anterior']].map(([k,t,s])=>`<label class="sw-f"><span class="grow">${t}<span class="small muted" style="display:block">${s}</span></span><input type="checkbox" role="switch" class="pu-c" data-k="${k}"${P[k]===false?'':' checked'}></label>`).join('');
  return h+`<p class="mhead">Probar</p><div class="row"><button class="btn" data-act="push-test">Enviarme una en 10 segundos</button><button class="btn" data-act="push-rec">Ver ya mi recordatorio</button><button class="btn ghost" data-act="push-off">Desactivar aquí</button></div></section>`; }
function viewAvisosMios(){ const l=E.avisos, n=sinLeer(); return `<section class="sec"><h3>Tus avisos</h3>${l.length?`<div class="row avs-b">${n?'<button class="btn sm" data-act="av-leer-todos">Marcar leídos</button>':''}<button class="btn sm danger" data-act="av-borrar-todos">${S.confirmAv?'¿Borrar todos?':'Borrar todos'}</button></div><ul class="list avs">${l.map(a=>{ const t=new Date(a.creado); return `<li class="li${a.leido?'':' nuevo'}"><div class="grow"><b>${esc(a.asunto)}</b>${a.leido?'':' <span class="rol">Nuevo</span>'}<div style="white-space:pre-line">${esc(a.texto)}</div><div class="small muted">${t.toLocaleDateString('es-ES',{day:'numeric',month:'short'})} · ${t.toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'})}</div></div>${a.leido?'':`<button class="rd" data-act="av-leer" data-arg="${esc(a.id)}" aria-label="Marcar como leído: ${esc(a.asunto)}">${ico('ok')}</button>`}<button class="rd" data-act="av-borrar" data-arg="${esc(a.id)}" aria-label="Borrar aviso: ${esc(a.asunto)}">${ico('papelera')}</button></li>`; }).join('')}</ul>`:'<p class="muted">No tienes avisos.</p>'}</section>`; }
async function bajarDocs(ids){ busy(1); if(ids.length>1) toast('Preparando los documentos…'); try{ const r=await api('documentos',{ids}); if(r.faltan) toast('No están en Drive '+r.faltan+' de los documentos. El resto sí se descarga.'); await guardar(r.nombre,b64(r.base64),'application/pdf'); }catch(e){ toast(e.message); } finally{ busy(-1); } }
async function driveHacer(que,P,ok){ busy(1); guardando(true); try{ const r=await api(que,P); S.confirmDr=false; if(que==='driveConectar') S.clear.add('dr-url'); S.drCod=''; aplicar(r.estado); toast(ok); }catch(e){ toast(e.message); } finally{ busy(-1); guardando(false); } }
// Marca o borra avisos; con «todos» llega hasta el más reciente que se está viendo, no a los que entren mientras tanto
async function avisoHacer(que,id,todos,ok){ busy(1); guardando(true); try{ const r=await api('aviso',{que,id,todos}); E.avisos=r.avisos; try{ ls.set('estado',JSON.stringify(E)); }catch(_){} if(ok) toast(ok); rerender(); }catch(e){ toast(e.message); } finally{ busy(-1); guardando(false); } }
// Al abrir la app se quitan sus notificaciones de la pantalla del móvil; los avisos siguen dentro
function limpiarNotis(){ if('serviceWorker'in navigator&&!document.hidden&&S.token) navigator.serviceWorker.getRegistration().then(r=>r&&r.getNotifications?r.getNotifications():[]).then(l=>l.forEach(n=>n.close())).catch(()=>{}); }
function viewAjustes(){ return `<section class="sec"><h3>Apariencia</h3>${seg('tema',[['auto','Automático'],['claro','Claro'],['oscuro','Oscuro']].map(x=>[...x,(ls.get('tema')||'auto')===x[0]]))}<p class="muted small">En automático sigue el modo de tu móvil o PC.</p></section>`+secPush()+(soyDe()||S.data.master?secContacto():'')+
  (instalada?'':`<section class="sec"><h3>Instalar la app</h3>${instalar?'<button class="btn pri" data-act="instalar">Instalar en este dispositivo</button>':/iPhone|iPad/.test(UA)?'<p>En Safari, toca <b>Compartir</b> y luego <b>Añadir a pantalla de inicio</b>. Ábrela después desde el icono y entra con tu PIN.</p>':'<p>En el menú del navegador, elige <b>Instalar app</b> o <b>Añadir a pantalla de inicio</b>.</p>'}</section>`)+
  `<section class="sec"><h3>Mi PIN</h3><p class="muted">Al cambiarlo se cierra la sesión en tus otros dispositivos.</p><div class="grid2"><label class="f" for="pin-act">PIN actual<input type="password" inputmode="numeric" maxlength="6" id="pin-act" autocomplete="current-password"></label><label class="f" for="pin-new">PIN nuevo, 6 cifras<input type="password" inputmode="numeric" maxlength="6" id="pin-new" autocomplete="new-password"></label><label class="f" for="pin-rep">Repítelo<input type="password" inputmode="numeric" maxlength="6" id="pin-rep" autocomplete="new-password"></label></div><div class="row" style="margin-top:10px"><button class="btn" data-act="pin-change">Cambiar PIN</button></div></section><section class="sec"><h3>Sesión</h3><p>Has entrado como <b>${esc(E.yo.nombre)}</b>.</p><button class="btn" data-act="salir">Cerrar sesión</button></section>`; }
function viewRegistro(){
  const vis=S.vistosPrev||''; let h=`<section class="sec"><h3>Registro</h3><p class="muted">Todo lo que se hace en la app, del más reciente al más antiguo.</p>`;
  const ev=S.data.reg;
  if(!ev.length) return h+`<p class="muted">Aún no hay movimientos.</p></section>`;
  const conPdf=new Map(S.data.cambios.filter(c=>tieneDoc(c.id)).map(c=>[c.id,c]));
  return h+`<ul class="list">`+ev.map(e=>{ const dt=new Date(e.t), nuevo=e.t>vis&&e.autor!==yoId(); return `<li class="li${nuevo?' nuevo':''}"><div class="grow"><span class="eyebrow" style="display:block;margin:0 0 4px">${esc(e.tipo)}${nuevo?' · nuevo':''}</span>${esc(e.texto)}<div class="small muted">${dt.toLocaleDateString('es-ES',{day:'numeric',month:'short',year:'numeric'})} · ${dt.toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'})}</div></div>${e.ref&&conPdf.has(e.ref)&&e.tipo==='Cambio firmado'?pdfBtn(conPdf.get(e.ref)):''}${e.dia?`<button class="btn sm ghost" data-act="open" data-arg="${e.dia}">Ver día</button>`:''}</li>`; }).join('')+`</ul></section>`;
}
// ---------- órdenes por chat ----------
const EJEMPLOS=['pon vacaciones a Robles del 3 al 16 de noviembre','cambia la guardia de Soler del 1 nov con la de Campos del 5 nov','pon a Vidal en lugar de Lara el 12/11','permiso a Cano el 20 de noviembre','quita las vacaciones a Robles'];
function viewOrdenes(){
  let h=`<section class="sec"><h3>Órdenes</h3><p class="muted">Escribe lo que quieres hacer. La app te enseña cómo lo ha entendido y no cambia nada hasta que pulses Aplicar. Puedes poner varias órdenes, una por línea.</p>
  <textarea id="ord-in" placeholder="Ej.: pon vacaciones a Robles del 3 al 16 de noviembre" aria-label="Orden"></textarea>
  <div class="row" style="margin-top:10px"><button class="btn pri" data-act="ord-send">Interpretar</button></div></section>`;
  if(S.chat.length) h+=`<div class="chat">`;
  S.chat.forEach((m,i)=>{
    if(m.de==='yo'){ h+=`<div class="msg yo">${esc(m.texto)}</div>`; return; }
    const props=m.res.flatMap(r=>r.acciones);
    h+=`<div class="msg app">`;
    m.res.forEach(r=>{
      if(r.error) h+=`<div><span class="err">✕ «${esc(r.linea)}»</span><br><span class="small">${esc(r.error)}</span></div>`;
    });
    if(props.length){
      h+=`<div>${m.estado==='hecho'?'Hecho:':m.estado==='cancelado'?'Cancelado:':'Esto es lo que voy a hacer:'}</div><ul>`+props.map((a,j)=>{ const st=m.resultado&&m.resultado[j]; return `<li>${esc(a.desc)}${st?st.ok?' <span class="okk">✓</span>':` <span class="err">✕ ${esc(st.error)}</span>`:''}</li>`; }).join('')+`</ul>`;
      if(m.estado==='pendiente') h+=`<div class="row" style="margin-top:8px"><button class="btn pri sm" data-act="ord-ok" data-arg="${i}">Aplicar${props.length>1?' '+props.length+' cambios':''}</button><button class="btn sm ghost" data-act="ord-no" data-arg="${i}">Cancelar</button></div>`;
    }
    h+=`</div>`;
  });
  if(S.chat.length) h+=`</div>`;
  h+=`<section class="sec"><h3>Ejemplos</h3><p class="muted">Puedes poner o quitar vacaciones, bajas, permisos, cursos y presente o tiro, cambiar la guardia de dos personas y poner a alguien en lugar de otro. Toca uno para usarlo.</p><div class="ejs">${EJEMPLOS.map((e,i)=>`<button class="ej" data-act="ord-ej" data-arg="${i}">${esc(e)}</button>`).join('')}</div></section>`;
  return h;
}
function interprete(){ return crearInterprete({personas:S.data.personas,hoy:S.data.hoy,motor:S.motor,inc:S.data.inc.filter(i=>i.estado==='aprobada')}); }
// ---------- gestión ----------
function filaPersona(m,i,total,d){
  const prop=d.yo.propietario, esProp=m.id===d.config.propietario;
  let h=`<li class="li">${i!=null?`<select class="pos-sel" data-id="${m.id}" aria-label="Puesto en el orden" title="Puesto: elige el número para moverlo ahí">${Array.from({length:total},(_,k)=>`<option value="${k+1}"${k===i?' selected':''}>${k+1}</option>`).join('')}</select>`:''}<div class="grow">`;
  if(S.renaming===m.id) h+=`<div class="row"><input id="rn-${m.id}" value="${esc(m.nombre)}" aria-label="Nombre" style="flex:1;min-width:140px"><button class="btn sm pri" data-act="ren-save" data-arg="${m.id}">Guardar</button><button class="btn sm ghost" data-act="ren-cancel">Cancelar</button></div>`;
  else h+=`<b>${esc(m.nombre)}</b>`;
  const pp=d.personas.find(x=>x.id===m.id)||{}, rol=esProp?'Propietario':m.visor?'Solo ve el cuadrante':m.master?'Master':'', ab=S.filaAb===m.id;
  if(rol) h+=`<div class="small rolp">${rol}</div>`;
  if(d.master) h+=`<div class="small muted contacto">${pp.telefono?`<a href="tel:${esc(pp.telefono.replace(/[^\d+]/g,''))}">${esc(pp.telefono)}</a>`:''}${pp.email?`<a href="mailto:${esc(pp.email)}">${esc(pp.email)}</a>`:''}${pp.telefono||pp.email?'':'Sin contacto'}</div>`;
  if(S.ctEd===m.id) h+=`<div class="grid2" style="margin-top:6px"><label class="f" for="ct-t">Teléfono<input id="ct-t" type="tel" value="${esc(pp.telefono||'')}"></label><label class="f" for="ct-e">Correo<input id="ct-e" type="email" value="${esc(pp.email||'')}"></label></div><div class="row"><button class="btn sm pri" data-act="ct-save" data-arg="${m.id}">Guardar contacto</button><button class="btn sm ghost" data-act="ct-ed" data-arg="${m.id}">Cancelar</button></div>`;
  if(S.pinMostrado&&S.pinMostrado.id===m.id) h+=`<div class="row" style="margin-top:6px;align-items:center"><span class="small">Nuevo PIN:</span><span class="pinbox">${esc(S.pinMostrado.pin)}</span><button class="btn sm ghost" data-act="pin-hide">Hecho</button></div>`;
  h+=`</div><button class="btn sm fila-b" data-act="fila" data-arg="${m.id}" aria-expanded="${ab}">${ab?'Cerrar':'Editar'}</button>`;
  if(!ab) return h+`</li>`;
  h+=`<div class="acts">`;
  if(i!=null) h+=`<button class="btn sm" data-act="up" data-arg="${m.id}"${i===0?' disabled':''}>Subir</button><button class="btn sm" data-act="down" data-arg="${m.id}"${i===total-1?' disabled':''}>Bajar</button>`;
  h+=`<button class="btn sm" data-act="ren" data-arg="${m.id}">Cambiar nombre</button>`;
  if(op('integrantes')) h+=`<button class="btn sm" data-act="ct-ed" data-arg="${m.id}">Teléfono y correo</button>`;
  if(!esProp||prop) h+=`<button class="btn sm" data-act="reset-pin" data-arg="${m.id}">Nuevo PIN</button>`;
  if(prop&&!esProp&&!m.visor) h+=`<button class="btn sm" data-act="set-master" data-arg="${m.id}">${m.master?'Quitar Master':'Hacer Master'}</button>`;
  if(prop&&m.master&&!esProp) h+=`<button class="btn sm" data-act="perm-ir" data-arg="${m.id}">Qué puede hacer</button>`;
  if(!esProp) h+=`<button class="btn sm danger" data-act="del" data-arg="${m.id}">${S.confirmDel===m.id?'¿Seguro?':'Eliminar'}</button>`;
  return h+`</div></li>`;
}
// Opciones de cada Master (solo el propietario)
function formIncEd(i){
  const sub=i.tipo==='permiso'?(i.subtipo||''):'';
  return `<li class="li" style="flex-wrap:wrap;background:var(--chip)"><div class="grid2" style="flex-basis:100%">
  <label class="f" for="ie-t">Tipo<select id="ie-t">${Object.entries(TIPOS).map(([k,v])=>`<option value="${k}"${k===i.tipo?' selected':''}>${v}</option>`).join('')}</select></label>
  <label class="f" for="ie-s">Tipo de permiso<select id="ie-s"><option value="">General</option>${Object.entries(PERMISOS).map(([k,v])=>`<option value="${k}"${k===sub?' selected':''}>${v.n}</option>`).join('')}</select></label>
  <label class="f" for="ie-d">Desde<input type="date" id="ie-d" value="${i.desde}"></label><label class="f" for="ie-h">Hasta<input type="date" id="ie-h" value="${i.hasta||i.desde}"></label>
  <label class="f" for="ie-n" style="grid-column:1/-1">Nota<input id="ie-n" value="${esc(i.nota||'')}"></label></div>
  <div class="row" style="margin-top:8px"><button class="btn pri" data-act="ie-save" data-arg="${i.id}">Guardar cambios</button><button class="btn ghost" data-act="ie-cancel">Cancelar</button></div></li>`;
}
const GRUPOS_OP={Cuadrante:['cambios','editar','coberturas','bloquear'],Personas:['aprobar','incidencias','actividades','integrantes'],Ajustes:['turnos','ajustes','nucleo'],Herramientas:['exportar','registro','ordenes']};
const FUN_OP={editar:'edicion',coberturas:'coberturas',bloquear:'bloqueos',aprobar:'solicitudes',actividades:'actividades',exportar:'exportar',registro:'registro',ordenes:'ordenes'};
function seccionMasters(d){
  const ms=d.personas.filter(p=>p.master&&p.id!==d.config.propietario), O=d.opcionesMaster||{}, N=Object.keys(O).length;
  let h=`<section class="sec" id="masters"><h3>Opciones de los Masters</h3><p class="muted">Elige qué puede hacer cada Master en «${esc(cu().nombre)}». Tú siempre lo tienes todo, y encender o apagar funciones es solo tuyo.</p>`;
  if(!ms.length) return h+`<p class="muted">No hay Masters en este cuadrante. Puedes nombrarlos en Integrantes, con «Editar».</p></section>`;
  return h+`<ul class="list">`+ms.map(p=>{ const q=p.quitados||[], n=N-q.filter(k=>O[k]).length, ab=S.permAbierto===p.id;
    return `<li class="li"><div class="grow"><b>${esc(p.nombre)}</b><div class="small muted">${n===N?'Puede hacerlo todo':n?`${n} de ${N} opciones`:'Ninguna opción'}</div></div><button class="btn sm" data-act="perm-ver" data-arg="${p.id}" aria-expanded="${ab}">${ab?'Cerrar':'Elegir'}</button>`+
      (ab?`<div class="perm-l"><div class="row"><button class="btn sm ghost" data-act="perm-todas" data-arg="${p.id}|1"${n===N?' disabled':''}>Activar todas</button><button class="btn sm ghost" data-act="perm-todas" data-arg="${p.id}|"${n?'':' disabled'}>Quitar todas</button></div>`+Object.entries(GRUPOS_OP).map(([g,l])=>`<p class="mhead">${g}</p>`+l.filter(k=>O[k]).map(k=>`<label class="sw-f"><span class="grow">${esc(O[k])}${FUN_OP[k]&&!fun(FUN_OP[k])?'<span class="small muted" style="display:block">Función apagada en este cuadrante</span>':''}</span><input type="checkbox" role="switch" class="perm-c" data-act="perm-tog" data-arg="${p.id}|${k}"${q.includes(k)?'':' checked'}></label>`).join('')).join('')+`</div>`:'')+`</li>`; }).join('')+`</ul></section>`;
}
// Bloqueo de meses
function seccionBloqueos(d){
  const b=d.bloqueos||{}, hoy=d.hoy, meses=[]; let m=d.hoy.slice(0,7);
  for(let k=-2;k<=12;k++){ const t=new Date(Date.UTC(+m.slice(0,4),+m.slice(5,7)-1+k,1)).toISOString().slice(0,7); if(d.config.ancla.fecha&&t<d.config.ancla.fecha.slice(0,7)) continue; meses.push(t); }
  Object.keys(b).forEach(k=>{ if(!meses.includes(k)) meses.push(k); }); meses.sort();
  return `<section class="sec"><h3>Bloquear meses</h3><p class="muted">Un mes bloqueado queda fijo: aunque añadas, quites o cambies de orden a integrantes, ese mes no se mueve y los meses siguientes continúan por quien tocaba. Los cambios de guardia y las ediciones a mano siguen funcionando. Si alguien coge una baja o vacaciones en un mes bloqueado, el día sale con aviso para que lo cambies a mano.</p><ul class="list">`+
    meses.map(k=>{ const x=b[k]; return `<li class="li"><div class="grow"><b>${MESES[+k.slice(5,7)-1]} ${k.slice(0,4)}</b>${x?`<div class="small muted">🔒 Bloqueado${x.autor?' por '+esc(nombre(x.autor)):''}${x.fecha?' el '+fmt(x.fecha.slice(0,10)):''}</div>`:''}</div><button class="btn sm${x?'':' pri'}" data-act="${x?'mes-desbloquear':'mes-bloquear'}" data-arg="${k}">${x?(S.confirmBq===k?'¿Seguro?':'Desbloquear'):(S.confirmBq===k?'¿Seguro?':'Bloquear')}</button></li>`; }).join('')+`</ul></section>`;
}
// Festivos para contar días hábiles de vacaciones
function seccionNucleo(d){
  const n=d.config.nucleo;
  return `<section class="sec"><h3>Núcleo de reacción</h3><p class="muted">Servicio localizado, como la imaginaria. Cada día se nombran 4, por orden de antigüedad (el orden del cuadrante), saltando a quien ese día está de guardia, sale de guardia, está de imaginaria o tiene vacaciones, baja o permiso. En las semanas de Navidad lo hace la mitad que libra esa semana. No cambia nada del cuadrante.</p>
  <div class="grid2"><label class="f" for="nu-d">Desde<input type="date" id="nu-d" value="${n?n.desde:''}"></label><label class="f" for="nu-h">Hasta<input type="date" id="nu-h" value="${n?n.hasta:''}"></label></div>
  <div class="row"><button class="btn pri" data-act="nu-save">Guardar</button>${n?'<button class="btn ghost" data-act="nu-off">Desactivar</button>':''}</div>${n?'':'<p class="small muted">Ahora está desactivado.</p>'}</section>`;
}
function seccionFestivos(d){
  const l=(d.config.festivos||[]).slice().sort(), hoy=d.hoy, fut=l.filter(x=>x>=D.add(hoy,-365));
  return `<section class="sec"><h3>Festivos</h3><p class="muted">Se usan para contar los días hábiles de las vacaciones (no cuentan sábados, domingos ni festivos). Vienen puestos los de Granada; revisa los locales de cada año cuando se publiquen.</p>
  <div class="row"><label class="f" for="fest-d">Añadir festivo<input type="date" id="fest-d"></label><button class="btn" data-act="fest-add">Añadir</button></div>
  <div class="chips" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px">${fut.map(x=>`<span class="chip" style="display:inline-flex;align-items:center;gap:6px;padding:4px 8px;border:1px solid var(--line);border-radius:99px">${esc(fmtLong(x))}<button class="btn sm ghost" style="padding:0 6px" data-act="fest-del" data-arg="${x}" aria-label="Quitar">×</button></span>`).join('')||'<span class="muted">No hay festivos.</span>'}</div></section>`;
}
// Si una parte de Gestión falla, se avisa en esa parte y el resto se ve igual
function seguro(nombre,f){ try{ return f(); }catch(err){ console.error(err); return `<section class="sec"><p class="note warn"><b>Error en «${esc(nombre)}».</b> Haz una captura y envíasela al creador de la app: ${esc(String(err&&err.message||err))} ${esc(String((err&&err.stack||'').split('\n').slice(0,3).join(' | ')))}</p></section>`; } }
function viewGestion0(){
  const d=S.data, a=d.config.ancla, hoy=d.hoy, fuera=d.personas.filter(p=>p.orden==null);
  let h='';
  if(d.yo.propietario) h+=seguro('Funciones',()=>secFunciones(d))+seguro('Opciones de los Masters',()=>seccionMasters(d))+seguro('Autorizaciones',()=>secAccesos(d));
  if(op('turnos')) h+=seguro('Turnos',()=>secTurnos(d));
  if(op('integrantes')) h+=seguro('Integrantes',()=>{ let h='';
  h+=`<section class="sec"><h3>Integrantes · ${S.orden.length}</h3><p class="muted">El orden de la lista es el orden de rotación. Cada persona entra con su PIN; con «Nuevo PIN» generas uno y se lo das.${d.yo.propietario?' Solo tú decides quién es Master.':''}</p>
  <div class="block"><h4>Añadir a alguien</h4><div class="grid2" style="margin-bottom:8px"><label class="f" for="add-m">Nueva persona<input id="add-m" placeholder="Empleo y apellidos" autocomplete="off"></label><label class="f" for="add-c">Dónde<select id="add-c"><option value="1">En el cuadrante</option><option value="0">Fuera del cuadrante (solo Master)</option><option value="visor">Visor (solo ve el cuadrante)</option></select></label></div>
  ${E.unidad?`<label class="f" for="add-e" style="margin-bottom:8px">O alguien que ya está en la unidad<select id="add-e"><option value="">No, es una persona nueva</option>${E.unidad.filter(p=>!enCuad(p.id)).map(p=>`<option value="${p.id}">${esc(p.nombre)}</option>`).join('')}</select></label>`:''}
  <div class="row" style="margin-bottom:8px"><button class="btn pri" data-act="add-m">Añadir</button></div></div>
  <div class="block" style="margin:8px 0"><h4>Fecha de los cambios de orden${S.ordDesde?' · desde el '+fmt(S.ordDesde):''}</h4><p class="small muted">Si eliges un día, mover, colocar, añadir o quitar integrantes solo cambia el cuadrante a partir de ese día. Los días anteriores se quedan como estaban. Si lo dejas vacío se recalcula todo desde el inicio, también los días pasados.</p>
  <div class="row"><label class="f" for="ord-desde">A partir del día<input type="date" id="ord-desde" value="${esc(S.ordDesde||'')}"></label>${S.ordDesde?`<button class="btn sm ghost" data-act="ord-limpiar">Quitar fecha</button>`:''}</div>
  ${(d.ordenHist||[]).length?`<ul class="list" style="margin-top:8px">${d.ordenHist.map(t=>`<li class="li"><div class="grow small">Cambio de orden a partir del <b>${fmt(D.add(t.hasta,1))}</b>: hasta el ${fmt(t.hasta)} se usa el orden anterior.</div><button class="btn sm ghost" data-act="corte-del" data-arg="${t.hasta}">${S.confirmCorte===t.hasta?'¿Seguro?':'Quitar'}</button></li>`).join('')}</ul>`:''}</div>
  <ul class="list">`;
  S.orden.forEach((m,i)=>{ h+=filaPersona(m,i,S.orden.length,d); });
  h+=`</ul></section>`;
  if(fuera.length) h+=`<section class="sec"><h3>Fuera del cuadrante</h3><ul class="list">${fuera.map(m=>filaPersona(m,null,0,d)).join('')}</ul></section>`;
  return h; });
  if(op('incidencias')) h+=seguro('Incidencias',()=>{ let h='';
  h+=`<section class="sec"><h3>Incidencias</h3><p class="muted">Vacaciones, bajas, permisos y cursos sacan a la persona del cuadrante esos días; las vacaciones bloquean además la víspera. El presente o tiro (7–15 h) no se puede poner a quien ese día está de guardia, imaginaria, saliente, vacaciones, baja o permiso.</p>
  <div class="grid2"><label class="f" for="inc-m">Integrante<select id="inc-m">${S.orden.map(m=>`<option value="${m.id}">${esc(m.nombre)}</option>`).join('')}</select></label>
  <label class="f" for="inc-t">Tipo<select id="inc-t">${Object.entries(TIPOS).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label>${subSelect('inc-s')}
  <label class="f" for="inc-d">Desde<input type="date" id="inc-d" value="${hoy}"></label><label class="f" for="inc-k">Días hábiles<input type="number" id="inc-k" min="1" max="60" inputmode="numeric" value="1"></label>
  <label class="f" for="inc-h">Hasta (vacío si es un día)<input type="date" id="inc-h"></label><p class="small muted" id="inc-hab" style="grid-column:1/-1;margin:0"></p>
  <label class="f" for="inc-n" style="grid-column:1/-1">Nota (opcional)<input id="inc-n" autocomplete="off"></label></div>
  <div class="row" style="margin-top:10px"><button class="btn pri" data-act="inc-add">Registrar incidencia</button></div>`;
  const lim=S.showPast?'0000':D.add(hoy,-1);
  const incs=d.inc.filter(i=>(i.hasta||i.desde)>=lim).sort((x,y)=>x.desde.localeCompare(y.desde));
  h+=`<ul class="list" style="margin-top:10px">`+(incs.length?incs.map(i=>`<li class="li"><div class="grow"><b>${esc(nombre(i.miembroId))}</b> · ${esc(nomInc(i))}<div class="small muted">${i.hasta&&i.hasta!==i.desde?`${fmt(i.desde)} – ${fmt(i.hasta)}`:fmtLong(i.desde)}${i.nota?' · '+esc(i.nota):''}</div></div><button class="btn sm" data-act="inc-ed" data-arg="${i.id}">Editar</button><button class="btn sm danger" data-act="inc-del" data-arg="${i.id}">Quitar</button></li>${S.incEd===i.id?formIncEd(i):''}`).join(''):`<li class="li muted">No hay incidencias ${S.showPast?'':'en curso ni futuras'}.</li>`)+`</ul>
  <button class="btn sm ghost" data-act="past">${S.showPast?'Ocultar pasadas':'Ver también las pasadas'}</button></section>`;
  return h; });
  if(op('actividades')&&fun('actividades')) h+=seguro('Actividades',()=>secActividades(d));
  if(op('incidencias')&&fun('presentes')) h+=seguro('Presente / tiro a varios',()=>seccionPresentes(hoy));
  if(op('bloquear')) h+=seguro('Bloquear meses',()=>seccionBloqueos(d));
  if(op('ajustes')) h+=seguro('Inicio, Navidad y festivos',()=>{ let h='';
  const ai=Math.max(0,S.orden.findIndex(m=>m.id===a.miembroId));
  h+=`<section class="sec"><h3>Inicio del cuadrante</h3><p class="muted">El día indicado entra el integrante elegido con los siguientes de la lista; desde ahí el orden sigue corrido.</p>
  <div class="grid2"><label class="f" for="an-f">Fecha<input type="date" id="an-f" value="${esc(a.fecha||'')}"></label><label class="f" for="an-m">Primero en entrar<select id="an-m">${S.orden.map((m,i)=>`<option value="${m.id}"${i===ai?' selected':''}>${esc(m.nombre)}</option>`).join('')}</select></label>
  <label class="f" for="hora">Hora de entrada de guardia<input type="time" id="hora" value="${esc(d.config.horaInicio)}"></label></div>
  <div class="row" style="margin-top:10px"><button class="btn pri" data-act="an-save">Guardar</button></div></section>`;
  if(fun('navidad')){ const Y=+hoy.slice(0,4), years=+hoy.slice(5,7)===1?[Y-1,Y]:[Y,Y+1];
  h+=`<section class="sec"><h3>Navidad</h3><p class="muted">El cuadrante se corta el día antes. Quien le tocaba entrar abre la semana de Nochebuena con la mitad del grupo (la mitad más uno si son impares); el resto hace la de Nochevieja. Después vuelve el orden corrido.</p>`;
  for(const yy of years){
    const raw=d.config.navidad[yy], malo=raw&&!/^\d{4}-\d{2}-\d{2}$/.test(String(raw));
    if(malo) h+=`<p class="note warn">La fecha guardada para la Navidad de ${yy} no es válida (${esc(JSON.stringify(raw))}), así que se usa la automática. Elige la fecha correcta abajo y pulsa Guardar.</p>`;
    const s=S.motor.xmasStart(yy), custom=!!raw&&!malo, g=S.motor.sched(D.add(s,13)).groups[yy];
    h+=`<div class="block"><h4>Navidad ${yy}</h4><p class="small">Nochebuena: ${fmt(s)} – ${fmt(D.add(s,6))} · Nochevieja: ${fmt(D.add(s,7))} – ${fmt(D.add(s,13))}${custom?'':' <span class="muted">(automático)</span>'}</p>
    ${g?`<p class="small muted">1ª mitad: ${g.A.map(id=>esc(nombre(id))).join(', ')}<br>2ª mitad: ${g.B.map(id=>esc(nombre(id))).join(', ')||'—'}</p>`:''}
    <div class="row"><label class="f grow" for="nv-${yy}">Primer día de la semana de Nochebuena<input type="date" id="nv-${yy}" value="${s}"></label><button class="btn" data-act="nv-save" data-arg="${yy}">Guardar</button>${custom?`<button class="btn ghost" data-act="nv-reset" data-arg="${yy}">Automático</button>`:''}</div></div>`;
  }
  h+=`</section>`; }
  h+=seccionFestivos(d);
  return h; });
  if(op('nucleo')) h+=seguro('Núcleo de reacción',()=>seccionNucleo(d));
  const all=swaps().filter(s=>maxS(s.fecha,s.vuelta||'')>=D.add(hoy,-1));
  if(op('cambios')) h+=`<section class="sec"><h3>Cambios de guardia en vigor</h3>`+(all.length?`<ul class="list">`+all.map(s=>`<li class="li"><div class="grow">${swapText(s,null)}<div class="small muted">${estadoCambio(s)}</div></div>${pdfBtn(s)}<button class="btn sm danger" data-act="sw-del" data-arg="${s.id}">Anular</button></li>`).join('')+`</ul>`:`<p class="muted">No hay cambios en vigor.</p>`)+`</section>`;
  if(op('exportar')) h+=`<section class="sec"><h3>Exportar a hoja de cálculo</h3><p class="muted">Una fila por integrante y una columna por día. Guardias en naranja, vacaciones en verde y permisos, bajas y cursos en morado. Se descarga en Excel, con las notas de cambio en cada celda.</p>
  <div class="row"><label class="f" for="exp-mes">Mes<input type="month" id="exp-mes" value="${S.month}"></label><button class="btn pri" data-act="exportar">Exportar (.xlsx)</button></div></section>`;
  return h;
}
// ---------- gestión: funciones, turnos, accesos y actividades ----------
// Índice de Gestión: grupo, [clave, nombre, icono, apartados que enseña]
const GS=[['Personas',[['int','Integrantes','gente',['Integrantes','Fuera del cuadrante']],['inc','Vacaciones y bajas','sol',['Incidencias']],['act','Actividades','diana',['Actividades']],['pre','Presente o tiro a varios','diana',['Presente / tiro a varios']]]],
  ['Cuadrante',[['tur','Turnos','reloj',['Turnos']],['cam','Cambios en vigor','solicitudes',['Cambios de guardia en vigor']],['nuc','Núcleo de reacción','tel',['Núcleo de reacción']],['nav','Inicio, Navidad y festivos','mis',['Inicio del cuadrante','Navidad','Festivos']],['blo','Meses bloqueados','cand',['Bloquear meses']]]],
  ['App',[['fun','Funciones','int',['Funciones']],['mas','Qué puede hacer cada Master','gestion',['Opciones de los Masters']],['aut','Quién puede ver este cuadrante','ajustes',['Autorizaciones']],['reg','Registro','lista'],['ord','Órdenes escritas','chat'],['exp','Exportar a Excel','baja',['Exportar a hoja de cálculo']],['doc','Documentos en PDF','baja'],['cop','Volver a los datos de partida','reloj']]]];
function viewGestionTab(){ const d=S.data, t=document.createElement('template'); t.innerHTML=viewGestion0(); const secs=[...t.content.querySelectorAll('.sec')].filter(n=>!n.parentElement||!n.parentElement.closest('.sec')), de=l=>secs.filter(n=>{ const h=n.querySelector(':scope>h3'); return h&&l.includes(clavePl(h)); }), hay=g=>g[0]==='reg'?op('registro'):g[0]==='ord'?op('ordenes'):g[0]==='cop'?!!E.partida:g[0]==='doc'?fun('documentos')&&!!(E.drive||(E.docs||[]).length):de(g[3]).length>0;
  const g=GS.flatMap(x=>x[1]).find(x=>x[0]===S.gs); if(S.gs&&(!g||!hay(g))) S.gs=null;
  if(S.gs) return chips()+(S.gs==='reg'?viewRegistro():S.gs==='ord'?viewOrdenes():S.gs==='cop'?viewCopias():S.gs==='doc'?secDocs():`<div class="gsp${g[3].length===1||g[0]==='int'?' una':''}">${de(g[3]).map(n=>n.outerHTML).join('')}</div>`);
  const act=d.inc.filter(i=>i.estado==='aprobada'&&i.tipo!=='presente'&&i.desde<=d.hoy&&d.hoy<=(i.hasta||i.desde)).length, off=Object.keys(E.funciones).filter(k=>d.funciones[k]===false).length, si=S.motor.sistemaDe(d.hoy), nb=Object.keys(d.bloqueos||{}).length, fa=E.actividades.filter(x=>x.seccion===cu().seccion&&x.fecha>=d.hoy), pi=op('aprobar')?pendientesInc().length:0;
  const V={int:S.orden.length,inc:act?act+(act===1?' hoy':' hoy'):'',act:fa.length||'',tur:si.ciclo?'Americano':si.horas+' h',cam:swaps().filter(x=>maxS(x.fecha,x.vuelta||'')>=d.hoy).length||'',nuc:d.config.nucleo?'Activo':'',blo:nb||'',fun:off?off+(off===1?' apagada':' apagadas'):'Todas',mas:d.personas.filter(p=>p.master&&p.id!==d.config.propietario).length||'',reg:noLeidos()?noLeidos()+' sin ver':'',doc:E.drive&&!E.drive.activa?'Conectar Drive':''};
  return chips()+(pi?`<button class="pen ambar" data-act="tab" data-arg="solicitudes"><span class="grow"><b>${pi===1?'1 solicitud':pi+' solicitudes'} por aprobar</b></span>${ico('der')}</button>`:'')+GS.map(([n,l])=>{ const q=l.filter(hay); return q.length?`<h2 class="tit">${n}</h2><div class="ind">${q.map(x=>`<button data-act="gs" data-arg="${x[0]}">${ico(x[2])}<span class="grow">${x[1]}</span><span class="val">${V[x[0]]??''}</span>${ico('der')}</button>`).join('')}</div>`:''; }).join('')+secs.filter(n=>!n.querySelector(':scope>h3')).map(n=>n.outerHTML).join(''); }
function viewCopias(){ const t=new Date(E.partida.creada), f=t.toLocaleDateString('es-ES',{day:'numeric',month:'long',year:'numeric'});
  return `<section class="sec"><h3>Terminar las pruebas</h3><p>Deja la app como estaba el <b>${f}</b>. Se borra lo hecho desde entonces: cambios, vacaciones, integrantes, turnos, actividades, notas y registro.</p><p>Los PIN y las notificaciones de cada uno siguen igual.</p><p class="note warn"><b>Solo se puede usar una vez.</b> Después este apartado desaparece.</p><label class="f" for="cop-pin" style="margin-top:14px;max-width:240px">Tu PIN<input type="password" inputmode="numeric" maxlength="6" id="cop-pin" autocomplete="off"></label><div class="row"><button class="btn danger" data-act="cop-volver">Volver a los datos de partida</button></div></section>`; }
function secFunciones(d){ const F=E.funciones, g=[...new Set(Object.values(F).map(f=>f.g))]; return `<section class="sec"><h3>Funciones</h3><p class="muted">Enciende o apaga lo que quieras en «${esc(cu().nombre)}». Lo apagado desaparece para todos, pero no se borra nada. Solo tú ves esta parte.</p>${g.map(x=>`<p class="mhead">${x}</p>`+Object.entries(F).filter(e=>e[1].g===x).map(([k,f])=>`<label class="sw-f"><span class="grow">${esc(f.n)}</span><input type="checkbox" role="switch" class="fn-c" data-k="${k}"${d.funciones[k]!==false?' checked':''}></label>`).join('')).join('')}</section>`; }
const optH=v=>[24,12,8].map(h=>`<option value="${h}"${h===v?' selected':''}>${h} horas</option>`).join(''), optD=v=>[0,8,12,16,24,48].map(h=>`<option value="${h}"${h===v?' selected':''}>${h?h+' horas':'Sin mínimo'}</option>`).join('');
const CICLOS=[['MMTTNNLLLLLL','2 mañanas, 2 tardes, 2 noches y 6 libres'],['MMTTNNLLLL','2 mañanas, 2 tardes, 2 noches y 4 libres'],['MTNLL','Mañana, tarde, noche y 2 libres'],['MTNLLL','Mañana, tarde, noche y 3 libres'],['MMMMMLLTTTTTLLNNNNNLL','Una semana de cada, de lunes a viernes']], NOMC={M:'Mañana',T:'Tarde',N:'Noche',L:'Libre'};
const tipoTurno=s=>s.ciclo?`turno americano (${s.ciclo.p.split('').join(' ')})`:`turnos de ${s.horas} h, ${s.porTurno} por turno`;
const cicNuevo=()=>{ const b=S.br; b.ciclo.eq=null; b.minAuto=true; b.sim=null; rerender(); };
const optTipo=(v,am)=>`<option value="24"${!am&&v===24?' selected':''}>24 horas</option><option value="12"${!am&&v===12?' selected':''}>12 horas (día y noche)</option><option value="8"${!am&&v===8?' selected':''}>8 horas (orden corrido)</option><option value="A"${am?' selected':''}>Americano (mañana, tarde y noche)</option>`;
// Quiénes hacen los turnos del borrador, con su equipo al día
function equiposBr(b){ const ids=b.div?S.orden.map(p=>p.id).filter(id=>b.ids.includes(id)):S.orden.map(p=>p.id), E=equiposCiclo(b.ciclo.p); b.ciclo.eq=ids.length?repartirEquipos(ids,E,b.ciclo.eq):{}; return {ids,E,n:ids.length?porTurnoCiclo(b.ciclo.p,ids,b.ciclo.eq):{min:0,max:0}}; }
function formCiclo(b){ const c=b.ciclo, p=c.p, {ids,E,n}=equiposBr(b), paso=p.length/E, sv=p.replace(/L/g,'').length; if(b.minAuto) b.porTurno=Math.max(1,n.min);
  let h=`<label class="f" for="br-ciclo" style="margin-top:12px">Ciclo que repite cada persona<select id="br-ciclo" data-fresh>${CICLOS.map(x=>`<option value="${x[0]}"${x[0]===p?' selected':''}>${x[1]}</option>`).join('')}${CICLOS.some(x=>x[0]===p)?'':'<option value="" selected>Personalizado</option>'}</select></label>
  <p class="small muted" style="margin:10px 0 6px">Toca un día para cambiarlo entre mañana, tarde, noche y libre.</p><div class="cic">${p.split('').map((l,i)=>`<button class="k k${l}" data-act="cic-dia" data-arg="${i}" aria-label="Día ${i+1}: ${NOMC[l]}">${l}</button>`).join('')}</div>
  <div class="row"><button class="btn sm ghost" data-act="cic-mas"${p.length>=42?' disabled':''}>Añadir día</button><button class="btn sm ghost" data-act="cic-menos"${p.length<=2?' disabled':''}>Quitar el último</button></div>
  <p class="small" style="margin-top:12px">Vuelta de ${p.length} días: ${sv} de servicio y ${p.length-sv} libres. ${ids.length?`Son ${E} ${E===1?'equipo':'equipos'} y salen ${n.min===n.max?n.min:`entre ${n.min} y ${n.max}`} personas por turno.`:''}</p>`;
  if((p+p[0]).includes('NM')) h+='<p class="note warn">Después de una noche no puede ir una mañana: la noche acaba cuando empieza ese turno.</p>';
  if(ids.length&&ids.length<E) h+=`<p class="note warn">Hacen falta al menos ${E} personas para cubrir todos los turnos con este ciclo.</p>`;
  if(ids.length) h+=`<p class="small muted" style="margin:12px 0 0">Toca a alguien para pasarlo al equipo siguiente.</p>`+Array.from({length:E},(_,t)=>{ const g=ids.filter(id=>c.eq[id]===t); return `<p class="mhead">Equipo ${t+1} · empieza de ${NOMC[p[t*paso]].toLowerCase()} · ${g.length}</p><div class="ab">${g.map(id=>`<button data-act="cic-eq" data-arg="${id}">${esc(nombre(id))}</button>`).join('')||'<span class="small muted">Nadie</span>'}</div>`; }).join('');
  return h; }
function secTurnos(d){ const hoy=d.hoy, l=d.config.sistemas||[], a=S.motor.sistemaDe(hoy), b=S.br&&S.br.q===S.q?S.br:S.br={q:S.q,horas:a.horas,porTurno:a.ciclo?a.ciclo.min:a.porTurno,descanso:a.descanso,inicio:a.inicio,desde:D.add(hoy.slice(0,8)+'01',62).slice(0,8)+'01',div:false,nombre:'',ids:[],ciclo:a.ciclo?{p:a.ciclo.p,eq:Object.assign({},a.ciclo.eq)}:null,sim:null}, am=!!b.ciclo;
  let h=`<section class="sec"><h3>Turnos</h3><p class="muted">Ahora: ${tipoTurno(a)}, entrada a las ${a.inicio}. Prueba un cambio, compáralo y publícalo si te convence. Nadie lo ve hasta que lo publiques y los días anteriores no cambian.</p>`;
  const fut=l.filter(s=>s.desde>hoy); if(fut.length) h+=`<ul class="list">${fut.map(s=>`<li class="li"><div class="grow small">Desde el <b>${fmt(s.desde)}</b>: ${tipoTurno(s)}</div><button class="btn sm danger" data-act="sis-quitar" data-arg="${s.desde}">Quitar</button></li>`).join('')}</ul>`;
  if(d.yo.propietario) h+=`<label class="sw-f"><span class="grow">Dividir en dos cuadrantes</span><input type="checkbox" role="switch" id="br-div"${b.div?' checked':''}></label>`;
  if(b.div) h+=`<p class="small" style="margin-top:12px">Toca a quienes pasan al segundo (${b.ids.length} de ${S.orden.length}). El primero sigue con sus turnos de ahora.</p><div class="ab" style="margin-bottom:14px">${S.orden.map(p=>`<button data-act="br-p" data-arg="${p.id}" aria-pressed="${b.ids.includes(p.id)}">${esc(p.nombre)}</button>`).join('')}</div>`;
  h+=`<label class="f" for="br-horas" style="margin-bottom:12px">Tipo de turno${b.div?' del segundo':''}<select id="br-horas" data-fresh>${optTipo(b.horas,am)}</select></label>`;
  if(am) h+=formCiclo(b);
  h+=`<div class="grid2" style="margin-top:12px"><label class="f" for="br-porTurno">${am?'Mínimo por turno':'Personas por turno'}<input id="br-porTurno" data-fresh type="number" inputmode="numeric" min="1" max="20" value="${b.porTurno}"></label>${am?'':`<label class="f" for="br-descanso">Descanso mínimo<select id="br-descanso" data-fresh>${optD(b.descanso)}</select></label>`}<label class="f" for="br-inicio">${am?'Entrada de la mañana':'Hora de entrada'}<input id="br-inicio" data-fresh type="time" value="${b.inicio}"></label><label class="f" for="br-desde">Desde el día<input id="br-desde" data-fresh type="date" min="${D.add(hoy,1)}" value="${b.desde}"></label>${b.div?`<label class="f" for="br-nombre">Nombre del segundo<input id="br-nombre" data-fresh maxlength="60" value="${esc(b.nombre)}"></label>`:''}</div>`;
  if(am) h+=`<p class="small muted" style="margin-top:10px">Si alguien falta, su puesto no lo ocupa otro solo: si no se llega al mínimo sale «Por cubrir» y se pone a alguien en «Editar este día». Con este turno no hay imaginaria ni corte de Navidad.${b.ciclo.p.length%7===0&&/^.{5}LL/.test(b.ciclo.p)&&D.dow(b.desde)!==1?' <b>Este ciclo va por semanas: elige un lunes para empezar.</b>':''}</p>`;
  h+=`<div class="row" style="margin-top:12px"><button class="btn pri" data-act="br-sim">Comparar</button></div>`;
  if(b.sim) h+=`<div class="cmp" style="margin-top:14px"><div><h4>Ahora</h4>${resumen(S.motor,b.desde)}</div>${b.sim.map(c=>`<div><h4>${b.sim.length>1?esc(c.nombre):'Con el cambio'}</h4>${resumen(crearMotor(stDe(c.d)),b.desde,c)}</div>`).join('')}</div><div class="row" style="margin-top:12px"><button class="btn pri" data-act="br-pub">Publicar desde el ${fmt(b.desde)}</button><button class="btn" data-act="br-des">Descartar</button></div>`;
  h+=`<div class="block" style="margin-top:16px"><h4>Nombre del cuadrante</h4><div class="row"><label class="f grow" for="q-nom">Nombre<input id="q-nom" maxlength="60" value="${esc(cu().nombre)}"${d.yo.propietario?'':' disabled'}></label>${d.yo.propietario?'<button class="btn" data-act="q-nombre">Guardar</button>':''}</div></div>`;
  if(d.yo.propietario) h+=`<div class="block"><h4>Crear otro cuadrante</h4><div class="grid2"><label class="f" for="nq-n">Nombre<input id="nq-n" maxlength="60"></label><label class="f" for="nq-s">Sección<select id="nq-s"><option value="">La misma que este</option><option value="1">Una nueva</option></select></label><label class="f" for="nq-sn">Nombre de la sección nueva<input id="nq-sn" maxlength="60"></label><label class="f" for="nq-h">Tipo de turno<select id="nq-h">${optTipo(24,false)}</select></label><label class="f" for="nq-p">Personas por turno<input id="nq-p" type="number" min="1" max="20" value="4"></label><label class="f" for="nq-d">Empieza el<input id="nq-d" type="date" value="${D.add(hoy,1)}"></label></div><p class="small muted" style="margin-top:8px">Si eliges el americano, empieza con 2 mañanas, 2 tardes, 2 noches y 6 libres. Luego puedes cambiar el ciclo aquí mismo.</p><div class="row"><button class="btn" data-act="q-crear">Crear cuadrante</button></div></div>`;
  return h+'</section>'; }
function resumen(m,d0,c){ const o={}, n=30; let hu=0, to=0; for(let i=0;i<n;i++){ const y=m.dia(D.add(d0,i)); if(y) y.franjas.forEach(f=>f.ids.forEach((id,z)=>{ if(!id&&y.sobra&&y.sobra[f.desde+z]) return; to++; if(id){ (o[id]=o[id]||[0,0])[0]++; o[id][1]+=f.h; } else hu++; })); } const p=Math.max(1,m.ordenDe(d0).length), s=Object.values(o), nm=id=>esc(E.nombres[id]||((c&&c.d.personas.find(x=>x.id===id))||{}).nombre||'');
  return `<dl><dt>Puestos al día</dt><dd>${Math.round(to/n)}</dd><dt>Servicios por persona en 30 días</dt><dd>${(s.reduce((a,z)=>a+z[0],0)/p).toFixed(1).replace('.',',')}</dd><dt>Horas por persona en 30 días</dt><dd>${Math.round(s.reduce((a,z)=>a+z[1],0)/p)}</dd><dt>Puestos sin cubrir</dt><dd${hu?' style="color:var(--no)"':''}>${hu}</dd></dl>`+[0,1,2].map(i=>{ const d=D.add(d0,i), y=m.dia(d); return y?`<p class="mhead">${fmt(d)}</p><div class="nm">${y.franjas.map(f=>(y.franjas.length>1?`<span class="frn"><span class="k k${f.n[0]}">${f.n}</span></span>`:'')+f.ids.map((id,z)=>id?`<span class="pn">${nm(id)}</span>`:y.sobra&&y.sobra[f.desde+z]?'':'<span class="pn va">Por cubrir</span>').join('')).join('')}</div>`:''; }).join(''); }
function secAccesos(d){ const l=E.unidad.filter(p=>p.per[S.q]), o=E.unidad.filter(p=>!p.per[S.q]&&p.id!==E.yo.id); return `<section class="sec"><h3>Autorizaciones</h3><p class="muted">Quién puede ver o editar «${esc(cu().nombre)}», aunque no haga guardias en él.</p><ul class="list">${l.map(p=>`<li class="li"><div class="grow"><b>${esc(p.nombre)}</b></div><select class="ac-s" data-id="${p.id}" aria-label="Acceso de ${esc(p.nombre)}" style="width:auto"><option value="editar"${p.per[S.q]==='editar'?' selected':''}>Ver y editar</option><option value="ver"${p.per[S.q]==='ver'?' selected':''}>Solo ver</option><option value="">Quitar acceso</option></select></li>`).join('')||'<li class="li muted">Solo tú.</li>'}</ul><div class="grid2"><label class="f" for="ac-p">Persona<select id="ac-p"><option value="">Elige…</option>${o.map(p=>`<option value="${p.id}">${esc(p.nombre)}</option>`).join('')}</select></label><label class="f" for="ac-n">Acceso<select id="ac-n"><option value="ver">Solo ver</option><option value="editar">Ver y editar</option></select></label></div><div class="row"><button class="btn pri" data-act="ac-dar">Dar acceso</button></div></section>`; }
function secActividades(d){ const a=S.ac&&S.ac.q===S.q?S.ac:S.ac={q:S.q,tipo:'Tiro',fecha:D.add(d.hoy,7),desde:'07:00',hasta:'15:00',ids:[],l:null}, fut=E.actividades.filter(x=>x.seccion===cu().seccion&&x.fecha>=d.hoy), sec=(E.secciones.find(s=>s.id===cu().seccion)||{}).nombre;
  let h=`<section class="sec"><h3>Actividades</h3><p class="muted">Tiro, instrucción, cursos… para personas de cualquier cuadrante de «${esc(sec)}».</p><div class="grid2"><label class="f" for="ac-tipo">Actividad<input id="ac-tipo" data-fresh list="ac-l" maxlength="40" value="${esc(a.tipo)}"><datalist id="ac-l">${['Tiro','Presente','Instrucción','Curso','Reunión','Reconocimiento'].map(t=>`<option>${t}</option>`).join('')}</datalist></label><label class="f" for="ac-fecha">Día<input id="ac-fecha" data-fresh type="date" min="${d.hoy}" value="${a.fecha}"></label><label class="f" for="ac-desde">Desde<input id="ac-desde" data-fresh type="time" value="${a.desde}"></label><label class="f" for="ac-hasta">Hasta<input id="ac-hasta" data-fresh type="time" value="${a.hasta}"></label><label class="f" for="ac-nota" style="grid-column:1/-1">Nota (opcional)<input id="ac-nota" maxlength="200"></label></div>`;
  if(!a.l) h+='<div class="row"><button class="btn pri" data-act="ac-ver">Ver quién puede ir</button></div>'; else h+=[...new Set(a.l.map(p=>p.grupo))].map(g=>`<p class="mhead">${esc(g)}</p><div class="ab">${a.l.filter(p=>p.grupo===g).map(p=>`<button data-act="ac-t" data-arg="${p.id}" aria-pressed="${a.ids.includes(p.id)}"${p.no?' disabled':''}>${esc(p.nombre)}${p.no?', '+esc(p.no):''}</button>`).join('')}</div>`).join('')+`<div class="row" style="margin-top:12px"><button class="btn pri" data-act="ac-ok"${a.ids.length?'':' disabled'}>Convocar${a.ids.length?' a '+a.ids.length:''}</button><button class="btn" data-act="ac-todos">Marcar a todos los disponibles</button></div>`;
  return h+`<ul class="list" style="margin-top:12px">${fut.map(x=>`<li class="li"><div class="grow"><b>${esc(x.tipo)}</b> · ${fmt(x.fecha)}, ${x.desde} a ${x.hasta}<div class="small muted">${x.personas.length} personas${x.no&&x.no.length?`. <b style="color:var(--wa)">Ya no pueden: ${x.no.map(i=>esc(E.nombres[i]||'')).join(', ')}</b>`:''}</div></div><button class="btn sm danger" data-act="ac-x" data-arg="${x.id}">Quitar</button></li>`).join('')}</ul></section>`; }
// ---------- Excel ----------
const libreria=()=>window.ExcelJS?Promise.resolve():new Promise((ok,no)=>{ const s=document.createElement('script'); s.src='lib/exceljs.min.js'; s.onload=ok; s.onerror=()=>no(new Error('No se ha podido cargar el generador de Excel.')); document.head.appendChild(s); });
async function exportarExcel(mes){ await libreria(); const m=S.motor, [y,mm]=mes.split('-').map(Number), n=D.dim(y,mm), wb=new ExcelJS.Workbook(), tr=[], C={V:'93C47D',P:'B4A7D6',I:'F4B6C2',Q:'E6EEFB',G:'F6A54A',M:'F2D06B',T:'EE9168',N:'9DB7C9',D:'F2D06B'}, us=new Map();
  for(let i=1;i<=n;i++){ const o=m.ordenDe(mes+'-'+pad2(i)), u=tr[tr.length-1]; if(u&&u.o===o) u.d.push(i); else tr.push({o,d:[i]}); } const rell=c=>({type:'pattern',pattern:'solid',fgColor:{argb:'FF'+c}}), bo={style:'thin',color:{argb:'FFC9D0C8'}}, borde={top:bo,left:bo,bottom:bo,right:bo};
  tr.forEach((t,k)=>{ const ws=wb.addWorksheet(MESES[mm-1]+' '+(tr.length>1?k+1:y),{views:[{state:'frozen',xSplit:1,ySplit:1}],pageSetup:{orientation:'landscape',paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0}}); const cab=ws.addRow(['Integrante',...t.d.map(i=>i+'\n'+'DLMXJVS'[D.dow(mes+'-'+pad2(i))]),'Total']); cab.height=32; cab.eachCell(c=>{ c.fill=rell('1F5C4A'); c.font={bold:true,color:{argb:'FFFFFFFF'}}; c.alignment={horizontal:'center',vertical:'middle',wrapText:true}; c.border=borde; });
    t.o.forEach(id=>{ let g=0; const notas=[], cel=t.d.map(i=>{ const d=mes+'-'+pad2(i), x=m.dia(d), nn=notasDe(d)[id]; notas.push(nn&&nn.t); if(!x) return ['','']; const f=x.franjas.find(z=>z.ids.includes(id)), inc=S.data.inc.find(z=>z.miembroId===id&&z.estado==='aprobada'&&z.tipo!=='presente'&&z.desde<=d&&d<=(z.hasta||z.desde)); let r=['','']; if(f){ g++; r=[f.n[0],f.n[0],f.n]; } else if(inc){ const e=etiquetaInc(inc); r=[e.l,inc.tipo==='vacaciones'?'V':'P',e.n]; } else if(x.imaginaria.includes(id)) r=['i','I','Imaginaria']; else if((x.nucleo||[]).includes(id)) r=['N','Q','Núcleo de reacción']; else if(actsDe(d).some(a=>a.personas.includes(id))||x.pres.some(p=>p.miembroId===id)) r=['A','Q','Presente, tiro u otra actividad']; if(r[2]) us.set(r[0]+r[2],r); return r; });
      const row=ws.addRow([nombre(id),...cel.map(c=>c[0]),g]); row.eachCell({includeEmpty:true},(c,j)=>{ c.border=borde; c.alignment={horizontal:j===1?'left':'center',vertical:'middle'}; const z=cel[j-2], i=t.d[j-2]; if(z){ const w=D.dow(mes+'-'+pad2(i)); if(z[1]) c.fill=rell(C[z[1]]); else if(w===0||w===6) c.fill=rell('F3F4F1'); if(notas[j-2]) c.note=notas[j-2]; } }); });
    ws.getColumn(1).width=38; t.d.forEach((_,i)=>ws.getColumn(i+2).width=4.6); ws.getColumn(t.d.length+2).width=8; ws.addRow([]); us.forEach(r=>{ const f=ws.addRow(['',r[0],r[2]]); f.getCell(2).fill=rell(C[r[1]]); f.getCell(2).alignment={horizontal:'center'}; }); });
  await guardar(`Cuadrante ${cu().nombre} ${MESES[mm-1]} ${y}.xlsx`,await wb.xlsx.writeBuffer(),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); }
const ACT={
  'av-leer'(id){ return avisoHacer('leer',id,false); }, 'av-borrar'(id){ return avisoHacer('borrar',id,false,'Aviso borrado.'); },
  'av-leer-todos'(){ return avisoHacer('leer',E.avisos[0].id,true); },
  'av-borrar-todos'(){ if(!S.confirmAv){ S.confirmAv=E.avisos[0].id; return rerender(); } const id=S.confirmAv; S.confirmAv=null; return avisoHacer('borrar',id,true,'Avisos borrados.'); },
  tab(a){ S.confirmAv=null; S.abre=null; if(S.fs){ S.fs=false; document.body.classList.remove('fs'); } if(S.tab==='avisos'&&a!=='avisos') S.vistosPrev=S.vistos; S.tab=a; S.sheetDate=null; S.hoja=false; S.aju=false; S.gs=null; S.cb=null; S.mas=false; if(a!=='solicitudes') S.vac=false; rerender(); window.scrollTo(0,0); },
  prev(){ const [y,m]=S.month.split('-').map(Number); S.month=m===1?`${y-1}-12`:`${y}-${pad2(m-1)}`; rerender(); window.scrollTo(0,0); },
  next(){ const [y,m]=S.month.split('-').map(Number); S.month=m===12?`${y+1}-01`:`${y}-${pad2(m+1)}`; rerender(); window.scrollTo(0,0); },
  hoy(){ S.month=S.data.hoy.slice(0,7); S.scrollToday=true; rerender(); },
  atras(){ atras(); }, gs(k){ if(k==='reg'){ S.vistosPrev=S.vistos; } S.gs=k; if(k==='reg') marcarVistos(); rerender(); window.scrollTo(0,0); },
  async 'cop-volver'(){ const pin=val('cop-pin'); if(!/^\d{6}$/.test(pin)) return toast('Escribe tu PIN de 6 cifras.'); busy(1); guardando(true); try{ const r=await api('volverPartida',{pin}); S.gs=null; aplicar(r.estado); toast('Hecho. La app está como al principio.'); }catch(e){ toast(e.message); } finally{ S.clear.add('cop-pin'); busy(-1); guardando(false); rerender(); } },
  sem(n){ const h=S.data.hoy; S.sem=+n?D.add(S.sem||h,+n):''; if(S.sem===h) S.sem=''; rerender(); }, solo(){ S.solo=!S.solo; rerender(); }, 'lin-mas'(){ S.mas=true; rerender(); },
  'dia-mov'(n){ ACT.open(D.add(S.sheetDate||S.data.hoy,+n)); },
  irq(a){ const [q,t]=a.split('|'); if(q!==S.q){ S.q=q; ls.set('q',q); elegir(); } ACT.tab(t); }, abreq(a){ const [q,d]=a.split('|'); if(q&&q!==S.q&&E.cuadrantes.some(c=>c.id===q)){ S.q=q; ls.set('q',q); elegir(); } ACT.open(d); },
  'ir-equipo'(){ S.vista='equipo'; ACT.tab('cuadrante'); }, 'ir-vac'(){ const ab=S.tab==='solicitudes'?!S.vac:true; if(S.tab!=='solicitudes') ACT.tab('solicitudes'); S.vac=ab; rerender(); },
  'cb-ini'(a){ const [q,d]=(a||'').split('|'), de=S.tab==='cambio'?'solicitudes':S.tab; if(q&&q!==S.q){ S.q=q; ls.set('q',q); elegir(); } if(d&&yaPedida(yoId(),d)) return toast('Ya has pedido un cambio para esa guardia.'); S.cb={paso:d?2:1,dir:!!d,d:d||'',con:'',vuelta:'',de}; S.cbB=''; delete S.firmas['firma-sol']; S.hoja=false; S.sheetDate=d||null; S.tab='cambio'; S.clear.add('cb-bus'); rerender(); window.scrollTo(0,0); },
  'cb-d'(d){ Object.assign(S.cb,{d,paso:2,con:'',vuelta:''}); S.sheetDate=d; S.hoja=false; rerender(); window.scrollTo(0,0); }, 'cb-con'(id){ S.cb.con=S.cb.con===id?'':id; S.cb.vuelta=''; S.cb.fechas=false; rerender(); }, 'cb-todos'(){ S.cb.todos=!S.cb.todos; rerender(); }, 'cb-fechas'(){ S.cb.fechas=true; rerender(); },
  'cb-sig'(){ S.cb.paso=3; rerender(); window.scrollTo(0,0); }, 'cb-v'(v){ S.cb.vuelta=v||''; for(let i=0;i<6;i++){ S.clear.add('sw-im-'+i); S.clear.add('sw-nu-'+i); } rerender(); },
  open(d){ if(!d) return; S.sheetDate=d; S.swCon=''; S.imCon=''; S.nuCon=''; delete S.firmas['firma-nuc']; delete S.firmas['firma-sol']; delete S.firmas['firma-imag']; ['im-con','im-vuelta','mi-de','mi-a'].forEach(i=>S.clear.add(i)); ['sw-con','sw-vuelta'].concat(Array.from({length:60},(_,i)=>'ed-'+i)).forEach(i=>S.clear.add(i)); S.hoja=true; rerender(); },
  close(){ S.sheetDate=null; S.hoja=false; rerender(); },
  'firma-borrar'(id){ S.firmas[id]=[]; pintarPads(); },
  async 'sw-aceptar'(id){ const f=firmaDe('firma-'+id); if(!f) return toast('Firma en el recuadro para aceptar.');
    try{ await mutar('responderCambio',{id,aceptar:true,firma:f},'Cambio aceptado.'); delete S.firmas['firma-'+id]; }catch(e){} },
  async 'sw-rechazar'(id){ try{ await mutar('responderCambio',{id,aceptar:false},'Solicitud rechazada.'); }catch(e){} },
  async 'sw-cancelar'(id){ try{ await mutar('cancelarCambio',{id},'Solicitud cancelada.'); }catch(e){} },
  pdf(id){ return bajarDocs([id]); }, 'doc-todos'(){ const l=docsVer(); if(l.length>60) return toast('Son '+l.length+' documentos. Elige menos días: como mucho 60 de una vez.'); return bajarDocs(l.map(x=>x.id)); }, 'doc-ir'(){ S.docDe=S.tab; S.tab='documentos'; rerender(); window.scrollTo(0,0); },
  async 'dr-preparar'(){ busy(1); try{ S.drCod=(await api('drivePreparar')).codigo; rerender(); }catch(e){ toast(e.message); } finally{ busy(-1); } },
  async 'dr-copiar'(){ try{ await navigator.clipboard.writeText(S.drCod); toast('Código copiado.'); }catch(_){ toast('No se ha podido copiar. Prueba en el ordenador.'); } },
  'dr-conectar'(){ const url=val('dr-url').trim(); if(!url) return toast('Pega la dirección que termina en /exec.'); return driveHacer('driveConectar',{url},'Drive conectado.'); }, 'dr-subir'(){ return driveHacer('driveSubir',{},'Copiados en Drive.'); },
  'dr-quitar'(){ if(!S.confirmDr){ S.confirmDr=true; return rerender(); } return driveHacer('driveQuitar',{},'Drive desconectado. Lo que ya está en tu Drive sigue ahí.'); },
  async 'sol-enviar'(){ const tipo=val('sol-t'), subtipo=tipo==='permiso'?val('sol-s'):'', desde=val('sol-d'), hasta=val('sol-h')||desde, nota=val('sol-n').trim();
    if(!desde) return toast('Indica la fecha.'); if(hasta<desde) return toast('La fecha final es anterior a la inicial.');
    try{ await mutar('solicitarInc',{tipo,subtipo,desde,hasta,nota},'Solicitud enviada a los Masters.'); S.clear.add('sol-h'); S.clear.add('sol-n'); rerender(); }catch(e){} },
  async 'sol-cancelar'(id){ try{ await mutar('cancelarSolicitud',{id},'Solicitud cancelada.'); }catch(e){} },
  async 'inc-aprobar'(id){ try{ await mutar('resolverInc',{id,aprobar:true},'Aprobada. Ya está en el cuadrante.'); }catch(e){} },
  async 'inc-rechazar'(id){ try{ await mutar('resolverInc',{id,aprobar:false},'Rechazada.'); }catch(e){} },
  async 'email-save'(){ try{ await mutar('setEmail',{email:val('mi-email').trim(),telefono:val('mi-tel').trim(),visible:document.getElementById('mi-vis').checked},'Datos de contacto guardados.'); S.ctMio=false; rerender(); }catch(e){} },
  'ct-mio'(){ S.ctMio=!S.ctMio; S.clear.add('mi-email'); S.clear.add('mi-tel'); rerender(); },
  'ct-ed'(id){ S.ctEd=S.ctEd===id?null:id; rerender(); },
  async 'ct-save'(id){ try{ await mutar('setContacto',{id,telefono:val('ct-t').trim(),email:val('ct-e').trim()},'Contacto guardado.'); S.ctEd=null; rerender(); }catch(e){} },
  async 'corte-del'(h){ if(S.confirmCorte!==h){ S.confirmCorte=h; toast('Pulsa otra vez para quitar este cambio de orden. Esos días pasarán a usar el orden siguiente.'); return; } S.confirmCorte=null; try{ await mutar('quitarCorteOrden',{hasta:h},'Cambio de orden quitado.'); }catch(e){} },
  async exportar(){ const mes=val('exp-mes')||S.month; busy(1); toast('Preparando la hoja de cálculo…');
    try{ await exportarExcel(mes); toast('Excel preparado.'); call('exportado',{mes}).then(r=>r.estado&&aplicar(r.estado)).catch(()=>{}); }catch(e){ toast(e.message); } finally{ busy(-1); } },
  async 'sw-save'(d){ const con=val('sw-con'), vuelta=val('sw-vuelta')||null; if(!con) return toast('Elige un compañero.');
    const imag=[...document.querySelectorAll('[id^="sw-im-"]')].map(e=>({dia:e.dataset.dia,de:e.dataset.de,a:e.value}));
    if(imag.some(x=>!x.a)) return toast('Elige quién hará la imaginaria para poder enviar el cambio.');
    const nucleo=[...document.querySelectorAll('[id^="sw-nu-"]')].map(e=>({dia:e.dataset.dia,de:e.dataset.de,a:e.value}));
    if(nucleo.some(x=>!x.a)) return toast('Elige quién hará el núcleo de reacción para poder enviar el cambio.');
    const pb=problemaCambio(d,yoId(),con,vuelta);
    const f=firmaDe('firma-sol'); if(!f) return toast('Firma en el recuadro antes de enviar.');
    try{ await mutar('addCambio',{fecha:d,a:con,vuelta,firma:f,imag,nucleo},'Solicitud enviada. '+nombre(con)+' tiene que aceptarla y firmar.'+(pb?' Quedará en espera: '+pb+'.':'')); delete S.firmas['firma-sol']; S.sheetDate=null; S.cb=null; S.tab='solicitudes'; rerender(); window.scrollTo(0,0); }catch(e){} },
  async 'im-save'(d){ const con=val('im-con'), vuelta=val('im-vuelta')||null; if(!con) return toast('Elige un compañero.');
    const f=firmaDe('firma-imag'); if(!f) return toast('Firma en el recuadro antes de enviar.');
    try{ await mutar('addCambio',{tipo:'imaginaria',fecha:d,a:con,vuelta,firma:f},'Solicitud enviada. '+nombre(con)+' tiene que aceptarla y firmar.'); delete S.firmas['firma-imag']; S.imCon=''; S.sheetDate=null; rerender(); }catch(e){} },
  async 'nu-cambio'(d){ const con=val('nu-con'); if(!con) return toast('Elige un compañero.'); const f=firmaDe('firma-nuc'); if(!f) return toast('Firma en el recuadro antes de enviar.');
    try{ await mutar('addCambio',{tipo:'nucleo',fecha:d,a:con,firma:f},'Solicitud enviada. '+nombre(con)+' tiene que aceptarla y firmar.'); delete S.firmas['firma-nuc']; S.nuCon=''; S.sheetDate=null; rerender(); }catch(e){} },
  async 'mn-save'(d){ const de=val('mn-de'), a=val('mn-a'); if(!de||!a) return toast('Elige quién deja el núcleo y quién entra.');
    try{ await mutar('cambioMaster',{tipo:'nucleo',de,a,fecha:d},'Núcleo nombrado.'); S.clear.add('mn-de'); S.clear.add('mn-a'); }catch(e){} },
  async 'mi-save'(d){ const de=val('mi-de'), a=val('mi-a'); if(!de||!a) return toast('Elige quién deja la imaginaria y quién entra.');
    try{ await mutar('cambioMaster',{tipo:'imaginaria',de,a,fecha:d},'Imaginaria nombrada.'); S.clear.add('mi-de'); S.clear.add('mi-a'); }catch(e){} },
  async 'sw-del'(id){ try{ await mutar('anularCambio',{id},'Cambio anulado.'); }catch(e){} },
  async 'mes-bloquear'(m){ if(S.confirmBq!==m){ S.confirmBq=m; toast('Pulsa otra vez «Bloquear» para confirmar. Ese mes quedará fijo aunque cambie la lista.'); return; } S.confirmBq=null; try{ await mutar('bloquearMes',{mes:m},'Mes bloqueado.'); }catch(e){} },
  async 'mes-desbloquear'(m){ if(S.confirmBq!==m){ S.confirmBq=m; toast('Pulsa otra vez «Desbloquear» para confirmar. Ese mes se volverá a calcular con la lista actual.'); return; } S.confirmBq=null; try{ await mutar('desbloquearMes',{mes:m},'Mes desbloqueado.'); }catch(e){} },
  'perm-ver'(id){ S.permAbierto=S.permAbierto===id?null:id; rerender(); },
  async 'perm-tog'(arg){ const [id,k]=arg.split('|'); const p=S.byId[id]; const q=new Set(p.quitados||[]); if(q.has(k)) q.delete(k); else q.add(k);
    try{ await mutar('setPermisos',{id,quitados:[...q]},'Opciones guardadas.'); }catch(e){ rerender(); } },
  async 'perm-todas'(arg){ const [id,on]=arg.split('|'); try{ await mutar('setPermisos',{id,quitados:on?[]:Object.keys(S.data.opcionesMaster)},'Opciones guardadas.'); }catch(e){} },
  'perm-ir'(id){ S.permAbierto=id; S.gs='mas'; rerender(); window.scrollTo(0,0); },
  fila(id){ S.filaAb=S.filaAb===id?null:id; S.renaming=S.ctEd=null; rerender(); },
  async 'nu-save'(){ const desde=val('nu-d'), hasta=val('nu-h'); if(!desde||!hasta) return toast('Pon las dos fechas.'); try{ await mutar('setConfig',{nucleo:{desde,hasta,activo:true}},'Núcleo de reacción guardado.'); }catch(e){} },
  async 'nu-off'(){ const n=S.data.config.nucleo; try{ await mutar('setConfig',{nucleo:{desde:n.desde,hasta:n.hasta,activo:false}},'Núcleo de reacción desactivado.'); }catch(e){} },
  async 'fest-add'(){ const v=val('fest-d'); if(!v) return toast('Elige una fecha.'); const l=[...new Set([...(S.data.config.festivos||[]),v])].sort(); try{ await mutar('setConfig',{festivos:l},'Festivo añadido.'); }catch(e){} },
  async 'fest-del'(v){ const l=(S.data.config.festivos||[]).filter(x=>x!==v); try{ await mutar('setConfig',{festivos:l},'Festivo quitado.'); }catch(e){} },
  async sortear(d){ if(S.confirmSorteo!==d){ S.confirmSorteo=d; toast('Pulsa otra vez para sortear. Solo se puede hacer una vez.'); return; } S.confirmSorteo=null;
    try{ await mutar('sortear',{fecha:d},'Turnos sorteados.'); }catch(e){} },
  async 'cob-add'(d){ const ausente=val('cob-a'), cubre=val('cob-c'), motivo=val('cob-m').trim(); if(!ausente||!cubre) return toast('Elige quién falta y quién cubre.'); if(!motivo) return toast('Escribe el motivo de la ausencia.');
    try{ await mutar('cubrirAusencia',{fecha:d,ausente,cubre,motivo},'Cobertura registrada. El cuadrante se ha reordenado.'); S.clear.add('cob-m'); }catch(e){} },
  async 'cob-del'(id){ try{ await mutar('quitarCobertura',{id},'Cobertura deshecha.'); }catch(e){} },
  async 'ed-save'(d){ const ms=dia(d).base.map((_,i)=>val('ed-'+i)||null); const ids=ms.filter(Boolean); if(new Set(ids).size!==ids.length) return toast('Hay una persona repetida en el mismo día.');
    const motivo=val('ed-mot').trim(); if(!motivo){ toast('Escribe el motivo del cambio y por qué.'); const e=document.getElementById('ed-mot'); if(e) e.focus(); return; }
    try{ await mutar('setEd',{fecha:d,miembros:ms,motivo},'Día guardado.'); }catch(e){} },
  async 'ed-reset'(d){ const motivo=val('ed-mot').trim(); Array.from({length:60},(_,i)=>'ed-'+i).concat('ed-mot').forEach(i=>S.clear.add(i)); try{ await mutar('delEd',{fecha:d,motivo},'Día devuelto al automático.'); }catch(e){} },
  async 'add-m'(){ const n=val('add-m').trim(), ex=val('add-e'); if(!n&&!ex) return toast('Escribe un nombre.'); const enC=val('add-c')==='1', tipo=val('add-c')==='visor'?'visor':'';
    try{ const r=await mutar('addPersona',{nombre:n,existente:ex||undefined,enCuadrante:enC,tipo,desde:S.ordDesde||''},ex?'Añadido. Entra con el PIN que ya tiene.':'Añadido. Dale su PIN.'); S.clear.add('add-m'); S.clear.add('add-e'); if(r.pin) S.pinMostrado={id:r.id,pin:r.pin}; rerender(); }catch(e){} },
  async up(id){ try{ await mutar('moverPersona',{id,dir:-1,desde:S.ordDesde||''}); }catch(e){} },
  async down(id){ try{ await mutar('moverPersona',{id,dir:1,desde:S.ordDesde||''}); }catch(e){} },
  'ord-limpiar'(){ S.ordDesde=''; S.clear.add('ord-desde'); rerender(); },
  ren(id){ S.renaming=id; rerender(); setTimeout(()=>{ const e=document.getElementById('rn-'+id); if(e) e.focus(); },30); },
  'ren-cancel'(){ S.renaming=null; rerender(); },
  async 'ren-save'(id){ const n=val('rn-'+id).trim(); if(!n) return; S.renaming=null; try{ await mutar('updPersona',{id,nombre:n},'Nombre guardado.'); }catch(e){} },
  async 'reset-pin'(id){ try{ const r=await mutar('resetPin',{id}); S.pinMostrado={id:r.id,pin:r.pin}; rerender(); }catch(e){} },
  'pin-hide'(){ S.pinMostrado=null; rerender(); },
  async 'set-master'(id){ const p=S.byId[id]; try{ await mutar('setMaster',{id,master:!p.master},p.master?'Ya no es Master.':'Ahora es Master.'); }catch(e){} },
  async del(id){ if(S.confirmDel!==id){ S.confirmDel=id; return rerender(); } S.confirmDel=null; try{ await mutar('delPersona',{id,desde:S.ordDesde||''},'Eliminado.'); }catch(e){} },
  async 'inc-add'(){ const miembroId=val('inc-m'), tipo=val('inc-t'), subtipo=tipo==='permiso'?val('inc-s'):'', desde=val('inc-d'), hasta=val('inc-h')||desde, nota=val('inc-n').trim();
    if(!miembroId||!desde) return toast('Elige integrante y fecha.'); if(hasta<desde) return toast('La fecha final es anterior a la inicial.');
    if(tipo==='presente'){ const c=conflictoRango(miembroId,desde,hasta); if(c) return toast('No se puede: '+nombre(miembroId)+' '+c+'.'); }
    try{ await mutar('addInc',{miembroId,tipo,subtipo,desde,hasta,nota},'Incidencia registrada.'); S.clear.add('inc-h'); S.clear.add('inc-n'); rerender(); }catch(e){} },
  'pm-todos'(){ const P=S.pm; S.orden.forEach(m=>{ if(!conflictoRango(m.id,P.de,P.ha)) P.sel[m.id]=true; }); rerender(); },
  'pm-ninguno'(){ S.pm.sel={}; rerender(); },
  async 'pm-add'(){ const P=S.pm, ids=S.orden.map(m=>m.id).filter(id=>P.sel[id]); if(!ids.length) return toast('Marca al menos un integrante.');
    const ha=P.ha&&P.ha>=P.de?P.ha:P.de; P.nota=val('pm-n').trim();
    try{ await mutar('addPresentes',{ids,desde:P.de,hasta:ha,nota:P.nota},'Presente / tiro puesto a '+ids.length+'.'); S.pm={de:P.de,ha:'',sel:{}}; rerender(); }catch(e){} },
  'inc-ed'(id){ S.incEd=S.incEd===id?null:id; rerender(); },
  'ie-cancel'(){ S.incEd=null; rerender(); },
  async 'ie-save'(id){ const tipo=val('ie-t'), subtipo=tipo==='permiso'?val('ie-s'):'', desde=val('ie-d'), hasta=val('ie-h')||desde, nota=val('ie-n');
    if(!desde) return toast('Pon la fecha.'); if(hasta<desde) return toast('La fecha final es anterior a la inicial.');
    try{ await mutar('updInc',{id,tipo,subtipo,desde,hasta,nota},'Incidencia modificada.'); S.incEd=null; rerender(); }catch(e){} },
  async 'inc-del'(id){ try{ await mutar('delInc',{id},'Incidencia quitada.'); }catch(e){} },
  past(){ S.showPast=!S.showPast; rerender(); },
  async 'an-save'(){ const f=val('an-f'), m=val('an-m'), hr=val('hora')||'08:00'; if(!f||!m) return toast('Indica fecha e integrante.'); try{ await mutar('setConfig',{ancla:{fecha:f,miembroId:m},horaInicio:hr},'Inicio guardado.'); }catch(e){} },
  async 'nv-save'(Y){ const v=val('nv-'+Y); if(!v) return; const nv=Object.assign({},S.data.config.navidad,{[Y]:v}); try{ await mutar('setConfig',{navidad:nv},'Navidad '+Y+' guardada.'); }catch(e){} },
  async 'nv-reset'(Y){ const nv=Object.assign({},S.data.config.navidad); delete nv[Y]; try{ await mutar('setConfig',{navidad:nv},'Navidad '+Y+' en automático.'); }catch(e){} },
  fs(){ S.fs=!S.fs; document.body.classList.toggle('fs',S.fs); if(S.fs){ try{ const r=document.documentElement; (r.requestFullscreen||r.webkitRequestFullscreen||function(){}).call(r); }catch(e){} } else { try{ if(document.fullscreenElement) document.exitFullscreen(); }catch(e){} } rerender(); window.scrollTo(0,0); },
  nota(t){ notaFlotante(t); },
  vista(v){ S.vista=['mes','cal','equipo'].includes(v)?v:'dias'; ls.set('vista',S.vista); rerender(); },
  'ord-ej'(i){ const t=$('#ord-in'); if(t){ t.value=EJEMPLOS[+i]; t.focus(); t.scrollIntoView({block:'center'}); } },
  'ord-send'(){ const t=val('ord-in').trim(); if(!t) return toast('Escribe una orden.');
    const res=interprete()(t); S.chat.forEach(m=>{ if(m.estado==='pendiente') m.estado='cancelado'; });
    S.chat.push({de:'yo',texto:t}); S.chat.push({de:'app',res,estado:res.some(r=>r.acciones.length)?'pendiente':'info'});
    S.clear.add('ord-in'); rerender(); setTimeout(()=>{ const m=document.querySelectorAll('.msg.yo'), u=m[m.length-1]; if(u) window.scrollTo({top:u.getBoundingClientRect().top+scrollY-24}); },60); },
  'ord-no'(i){ const m=S.chat[+i]; if(m) m.estado='cancelado'; rerender(); },
  async 'ord-ok'(i){
    const m=S.chat[+i]; if(!m||m.estado!=='pendiente') return; m.estado='aplicando'; m.resultado=[]; rerender();
    const props=m.res.flatMap(r=>r.acciones); let bien=0;
    for(const a of props){
      busy(1);
      try{ const r=await call(a.accion,a.payload); if(r&&r.estado) aplicar(r.estado); if(r&&r.cola) tareas(); m.resultado.push({ok:true}); bien++; }
      catch(e){ m.resultado.push({ok:false,error:e.message}); }
      finally{ busy(-1); }
      rerender();
    }
    m.estado='hecho'; toast(bien===props.length?'Aplicado.':`Aplicadas ${bien} de ${props.length}. Revisa las que fallaron.`); rerender();
  },
  // entrada y cuenta
  'l-soy'(k){ Object.assign(S.L,{sel:k,paso:'pin',pin:'',err:''}); window.scrollTo(0,0); rerender(); }, 'l-otro'(){ Object.assign(S.L,{paso:'cod',cod:'',err:''}); ls.set('cod',null); rerender(); }, 'l-atras'(){ Object.assign(S.L,{paso:'nom',err:''}); rerender(); }, 'l-borra'(){ S.L.pin=S.L.pin.slice(0,-1); rerender(); },
  'l-n'(k){ if(S.L.pin.length<6&&!S.busy){ S.L.err=''; S.L.pin+=k; rerender(); if(S.L.pin.length===6) entrar(); } }, reintentar(){ S.sin=false; refrescar(); rerender(); },
  'ir-push'(){ ACT.tab('ajustes'); setTimeout(()=>{ const n=$('#push'); if(n) n.scrollIntoView({block:'start'}); },60); }, 'push-no'(){ ls.set('sinpush','1'); rerender(); },
  async 'push-on'(){ let p; try{ p=await Notification.requestPermission(); }catch(_){ p='denied'; } if(p!=='granted'){ rerender(); return toast('No has dado permiso para las notificaciones.'); } busy(1);
    try{ const r=await navigator.serviceWorker.ready, v=await r.pushManager.getSubscription(); if(v) await v.unsubscribe(); const c=E.push.clave, b=atob(c.replace(/-/g,'+').replace(/_/g,'/')), s=await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(b,x=>x.charCodeAt(0))}); await api('pushAlta',{sub:s.toJSON()}); S.pushOn=true; toast('Notificaciones activadas.'); }catch(e){ toast(e.estado?e.message:'No se han podido activar: '+(e.message||e)); } finally{ busy(-1); rerender(); } },
  async 'push-off'(){ busy(1); try{ const s=await pushSub(); if(s){ await api('pushBaja',{endpoint:s.endpoint}).catch(()=>{}); await s.unsubscribe(); } S.pushOn=false; toast('Desactivadas en este dispositivo.'); }catch(e){ toast(e.message); } finally{ busy(-1); rerender(); } },
  async 'push-test'(){ try{ await api('pushPrueba'); toast('Bloquea el móvil: te llega en 10 segundos.'); }catch(e){ toast(e.message); } }, async 'push-rec'(){ busy(1); try{ await api('pushPrueba',{que:'recordatorio'}); toast('Enviado.'); }catch(e){ toast(e.message); } finally{ busy(-1); } },
  async salir(){ busy(1); try{ const s=await pushSub(); if(s) await s.unsubscribe(); }catch(_){} S.pushOn=false; try{ await api('salir'); }catch(_){} busy(-1); if(S.token) salirLocal(); }, tema(k){ ponTema(k); rerender(); }, async instalar(){ const i=instalar; instalar=null; await i.prompt(); rerender(); },
  async 'pin-change'(){ const a=val('pin-act'), n=val('pin-new'); if(n!==val('pin-rep')) return toast('Los PIN nuevos no coinciden.'); busy(1); try{ await api('cambiarPin',{actual:a,nuevo:n}); toast('PIN cambiado.'); rerender(); }catch(e){ toast(e.message); } finally{ busy(-1); } },
  // navegación
  cuad(k){ S.q=k; ls.set('q',k); S.vistosPrev=''; S.sheetDate=null; S.hoja=false; elegir(); if(['hoy','ajustes','avisosmios'].includes(S.tab)) S.tab='cuadrante'; if(S.vista==='cal'&&S.tab==='cuadrante') S.vista='dias'; if(S.tab==='cambio') S.cb={paso:1,de:'solicitudes'}; S.scrollToday=S.month===E.hoy.slice(0,7); rerender(); window.scrollTo(0,0); },
  'ir-contacto'(){ S.tab='ajustes'; S.ctMio=true; rerender(); setTimeout(()=>{ const c=$('#contacto'); if(c) c.scrollIntoView({block:'center'}); },60); },
  async vcard(id){ const p=S.byId[id]; await guardar(p.nombre.replace(/[^\p{L}\d ]/gu,'').trim()+'.vcf',vc(p),'text/vcard'); }, async 'vcard-todos'(){ await guardar('Contactos '+cu().nombre+'.vcf',S.orden.filter(p=>p.id!==E.yo.id&&(p.telefono||p.email)).map(vc).join(''),'text/vcard'); },
  async 'nota-save'(d){ const t=val('nota-'+d).trim(); busy(1); try{ await api('nota',{fecha:d,texto:t}); if(t) E.notas[d]=t; else delete E.notas[d]; ls.set('estado',JSON.stringify(E)); toast(t?'Nota guardada.':'Nota borrada.'); rerender(); }catch(e){ toast(e.message); } finally{ busy(-1); } },
  async 'cal-ver'(){ busy(1); try{ S.cal=(await api('enlaceCalendario')).token; rerender(); }catch(e){ toast(e.message); } finally{ busy(-1); } }, async 'cal-nuevo'(){ busy(1); try{ S.cal=(await api('enlaceCalendario',{nuevo:true})).token; toast('Enlace nuevo. El anterior ya no funciona.'); rerender(); }catch(e){ toast(e.message); } finally{ busy(-1); } },
  async 'cal-copiar'(){ try{ await navigator.clipboard.writeText(CONFIG.api+'?c='+S.cal); toast('Enlace copiado.'); }catch(_){ toast('No se ha podido copiar.'); } },
  // turnos y cuadrantes
  'cic-dia'(i){ const c=S.br.ciclo, l='MTNL'; c.p=c.p.slice(0,+i)+l[(l.indexOf(c.p[+i])+1)%4]+c.p.slice(+i+1); if(!/[MTN]/.test(c.p)) c.p='M'+c.p.slice(1); cicNuevo(); }, 'cic-mas'(){ S.br.ciclo.p+='L'; cicNuevo(); }, 'cic-menos'(){ const c=S.br.ciclo, p=c.p.slice(0,-1); if(!/[MTN]/.test(p)) return; c.p=p; cicNuevo(); },
  'cic-eq'(id){ const c=S.br.ciclo; c.eq[id]=(c.eq[id]+1)%equiposCiclo(c.p); S.br.sim=null; rerender(); },
  'br-p'(id){ const l=S.br.ids, i=l.indexOf(id); i<0?l.push(id):l.splice(i,1); S.br.sim=null; rerender(); }, 'br-des'(){ S.br=null; toast('Descartado. No ha cambiado nada.'); rerender(); },
  async 'br-sim'(){ const b=S.br; busy(1); try{ const r=await api('simular',{cuadrante:S.q,que:b.div?'dividir':'setSistema',p:b}); b.sim=r.cuadrantes; rerender(); }catch(e){ toast(e.message); } finally{ busy(-1); } },
  async 'br-pub'(){ const b=S.br; try{ await mutar(b.div?'dividir':'setSistema',{horas:b.horas,porTurno:b.porTurno,descanso:b.descanso,inicio:b.inicio,desde:b.desde,nombre:b.nombre,ids:b.ids,ciclo:b.ciclo},'Publicado. Empieza el '+fmt(b.desde)+'.'); S.br=null; rerender(); }catch(_){} },
  async 'sis-quitar'(d){ try{ await mutar('quitarSistema',{desde:d},'Quitado.'); }catch(_){} }, async 'q-nombre'(){ try{ await mutar('setCuadrante',{nombre:val('q-nom')},'Nombre guardado.'); }catch(_){} },
  async 'q-crear'(){ try{ const r=await mutar('nuevoCuadrante',{nombre:val('nq-n'),seccion:val('nq-s')?val('nq-sn')||'Sección nueva':'',...(val('nq-h')==='A'?{ciclo:{p:CICLOS[0][0]},inicio:'07:00'}:{horas:+val('nq-h'),inicio:'08:00'}),porTurno:+val('nq-p'),descanso:0,desde:val('nq-d')},'Cuadrante creado. Añade ahora a sus integrantes.'); ACT.cuad(r.cuadrante); S.tab='gestion'; rerender(); }catch(_){} },
  async 'ac-dar'(){ const id=val('ac-p'); if(!id) return toast('Elige a una persona.'); try{ await mutar('setAcceso',{id,nivel:val('ac-n')},'Acceso guardado.'); }catch(_){} },
  // actividades
  async 'ac-ver'(){ const a=S.ac; busy(1); try{ a.l=(await api('disponibles',{cuadrante:S.q,fecha:a.fecha,desde:a.desde,hasta:a.hasta})).personas; a.ids=a.ids.filter(i=>a.l.some(p=>p.id===i&&!p.no)); rerender(); }catch(e){ toast(e.message); } finally{ busy(-1); } },
  'ac-t'(id){ const l=S.ac.ids, i=l.indexOf(id); i<0?l.push(id):l.splice(i,1); rerender(); }, 'ac-todos'(){ S.ac.ids=S.ac.l.filter(p=>!p.no).map(p=>p.id); rerender(); },
  async 'ac-ok'(){ const a=S.ac; try{ await mutar('addActividad',{tipo:a.tipo,fecha:a.fecha,desde:a.desde,hasta:a.hasta,nota:val('ac-nota'),ids:a.ids},'Convocados: '+a.ids.length+'.'); S.ac=null; S.clear.add('ac-nota'); rerender(); }catch(_){} }, async 'ac-x'(id){ if(S.confirmAc!==id){ S.confirmAc=id; return toast('Pulsa otra vez para quitarla. Se avisará a los convocados.'); } try{ await mutar('delActividad',{id},'Actividad quitada.'); }catch(_){} }
};
document.addEventListener('click',e=>{
  if(!e.target.closest('[data-act="nota"]')){ const n=$('#nota'); if(n) n.hidden=true; }
  if(e.target.closest('a[href]')) return;
  const pl=e.target.closest('.pl>h3,.pl>h4'); if(pl){ const k=clavePl(pl); S.abiertas.has(k)?S.abiertas.delete(k):S.abiertas.add(k); plegar(); return; }
  const b=e.target.closest('[data-act]');
  if(b){ const f=ACT[b.dataset.act]; if(f&&!b.disabled){ e.preventDefault(); if(b.dataset.act!=='del') S.confirmDel=null; f(b.dataset.arg); } return; }
  if(e.target.id==='sheet'){ S.sheetDate=null; S.hoja=false; rerender(); }
});
// ---------- presente / tiro a varios a la vez ----------
function conflictoRango(id,de,ha){ if(!de) return null; ha=ha&&ha>=de?ha:de; for(let x=de;x<=ha;x=D.add(x,1)){ const c=S.motor.conflictoPresente(id,x); if(c) return c+' el '+fmt(x); } return null; }
function seccionPresentes(hoy){
  const P=S.pm||(S.pm={de:hoy,ha:'',sel:{}}), de=P.de, ha=P.ha&&P.ha>=de?P.ha:de;
  const filas=S.orden.map(m=>{ const c=conflictoRango(m.id,de,ha); if(c) delete P.sel[m.id];
    return `<label class="pm-f${c?' pm-no':''}"><input type="checkbox" class="pm-c" value="${m.id}"${P.sel[m.id]?' checked':''}${c?' disabled':''}><span class="grow">${esc(m.nombre)}${c?`<span class="small muted"> — ${esc(c)}</span>`:''}</span></label>`; }).join('');
  const n=Object.keys(P.sel).length;
  return `<section class="sec" id="sec-pm"><h3>Presente / tiro a varios</h3><p class="muted">Elige las fechas y marca a los integrantes. Los que salen en gris no pueden ese día y se indica por qué.</p>
  <div class="grid2"><label class="f" for="pm-d">Desde<input type="date" id="pm-d" value="${de}"></label><label class="f" for="pm-h">Hasta (vacío si es un día)<input type="date" id="pm-h" value="${P.ha||''}"></label>
  <label class="f" for="pm-n" style="grid-column:1/-1">Nota (opcional)<input id="pm-n" autocomplete="off" value="${esc(P.nota||'')}"></label></div>
  <div class="row" style="margin:8px 0"><button class="btn sm ghost" data-act="pm-todos">Marcar todos los posibles</button><button class="btn sm ghost" data-act="pm-ninguno">Desmarcar</button></div>
  <div class="pm-lista">${filas}</div>
  <div class="row" style="margin-top:10px"><button class="btn pri" data-act="pm-add"${n?'':' disabled'}>Poner presente / tiro${n?' a '+n:''}</button></div></section>`;
}
function verSub(){ [['inc-t','inc-s'],['sol-t','sol-s']].forEach(([t,sub])=>{ const a=document.getElementById(t), b=document.getElementById(sub); if(a&&b) b.closest('label').hidden=a.value!=='permiso'; }); }
// Vacaciones: se eligen los días hábiles y la app calcula en qué día acaban (o al revés si se cambia «Hasta»)
const vacAntes={};
function verHabiles(cual){ ['sol','inc'].forEach(p=>{ const g=k=>document.getElementById(p+'-'+k), o=g('hab'); if(!o) return; const vac=g('t').value==='vacaciones', de=g('d').value; g('k').closest('label').hidden=!vac; o.style.color=''; if(!vac||!de){ o.textContent=''; if(g('h').dataset.auto||cual===p+'-t'&&vacAntes[p]){ g('h').value=''; delete g('h').dataset.auto; } vacAntes[p]=false; return; } vacAntes[p]=true;
  if(cual===p+'-h'&&g('h').value>=de) { g('k').value=Math.max(1,diasHabiles(de,g('h').value,fest())); delete g('h').dataset.auto; } else if(cual===p+'-k'||cual===p+'-d'||cual===p+'-t'||!g('h').value){ g('h').value=finHabil(de,g('k').value,fest()); g('h').dataset.auto='1'; }
  const ha=g('h').value, e=ha<de?'La fecha final es anterior a la inicial.':errorVacaciones(de,ha,fest()); o.textContent=e||'Son '+habilesTxt(de,ha)+': del '+diaTxt(de)+' al '+diaTxt(ha)+', incluido.'; if(e) o.style.color='var(--danger)'; }); }
document.addEventListener('change',e=>{ if(/^(sol|inc)-[tdhk]$/.test(e.target.id)) verHabiles(e.target.id);
  if(e.target.id==='ord-desde'){ S.ordDesde=e.target.value; rerender(); }
  if(e.target.classList&&e.target.classList.contains('pos-sel')){ const id=e.target.dataset.id, pos=+e.target.value; mutar('colocarPersona',{id,pos,desde:S.ordDesde||''},'Colocado en el puesto '+pos+(S.ordDesde?' a partir del '+fmt(S.ordDesde):'')+'.').catch(()=>{}); }
  if(e.target.id==='inc-t'||e.target.id==='sol-t') verSub();
  if(S.pm&&(e.target.id==='pm-d'||e.target.id==='pm-h')){ S.pm.nota=val('pm-n'); if(e.target.id==='pm-d') S.pm.de=e.target.value||S.pm.de; else S.pm.ha=e.target.value; rerender(); }
  if(S.pm&&e.target.classList&&e.target.classList.contains('pm-c')){ if(e.target.checked) S.pm.sel[e.target.value]=true; else delete S.pm.sel[e.target.value]; S.pm.nota=val('pm-n'); rerender(); } if(e.target.id==='sw-con'){ S.swCon=e.target.value; S.swVuelta=''; S.clear.add('sw-vuelta'); rerender(); } if(e.target.id==='sw-vuelta'){ S.swVuelta=e.target.value; rerender(); } if(e.target.id==='im-con'){ S.imCon=e.target.value; S.clear.add('im-vuelta'); rerender(); } if(e.target.id==='nu-con'){ S.nuCon=e.target.value; rerender(); } });
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&S.sheetDate){ S.sheetDate=null; S.hoja=false; rerender(); }
  if(e.key==='Enter'&&e.target.id==='ord-in'&&(e.metaKey||e.ctrlKey)){ e.preventDefault(); ACT['ord-send'](); }
  if(e.key==='Enter'&&e.target.id==='add-m'){ e.preventDefault(); ACT['add-m'](); }
  if(e.key==='Enter'&&e.target.id&&e.target.id.indexOf('rn-')===0){ e.preventDefault(); ACT['ren-save'](e.target.id.slice(3)); }
});
document.addEventListener('submit',e=>{ e.preventDefault(); if(e.target.dataset.f==='cod'){ S.L.cod=val('cod').trim(); if(S.L.cod) codigo(); } });
document.addEventListener('input',e=>{ if(e.target.id==='bus'){ S.L.bus=e.target.value; rerender(); } if(e.target.id==='b-eq'){ S.bEq=e.target.value; rerender(); } if(e.target.id==='cb-bus'){ S.cbB=e.target.value; rerender(); } });
document.addEventListener('change',async e=>{ const t=e.target, i=t.id||'';
  if(i==='quien'){ S.quien=t.value; rerender(); }
  if(/^doc-[dhk]$/.test(i)){ const f=docFil(), k=i.slice(4); if(k==='k'||t.value) f[k]=t.value; if(f.h<f.d) f[k==='d'?'h':'d']=f[k]; rerender(); }
  if(t.classList.contains('fn-c')){ const k=t.dataset.k; try{ await mutar('setFunciones',{f:{[k]:t.checked}},(t.checked?'Activado: ':'Desactivado: ')+E.funciones[k].n+'.'); }catch(_){ rerender(); } }
  if(t.classList.contains('pu-c')){ const p={...(E.push.prefs||{})}; if(t.checked) delete p[t.dataset.k]; else p[t.dataset.k]=false; try{ E.push.prefs=(await api('pushPrefs',{prefs:p})).prefs; ls.set('estado',JSON.stringify(E)); }catch(e){ toast(e.message); } rerender(); }
  if(t.classList.contains('ac-s')){ try{ await mutar('setAcceso',{id:t.dataset.id,nivel:t.value},'Acceso guardado.'); }catch(_){ rerender(); } }
  if(/^br-/.test(i)&&S.br){ const k=i.slice(3); const b=S.br; if(k==='ciclo'){ if(t.value){ b.ciclo.p=t.value; cicNuevo(); } return; }
    if(k==='horas'){ const am=t.value==='A', antes=!!b.ciclo; b.horas=am?8:+t.value; b.ciclo=am?b.ciclo||{p:CICLOS[0][0],eq:null}:null; if(am!==antes){ b.minAuto=am; if(am) b.inicio='07:00'; else { b.porTurno=S.motor.sistemaDe(S.data.hoy).ciclo?4:S.motor.sistemaDe(S.data.hoy).porTurno; b.inicio=S.motor.sistemaDe(S.data.hoy).inicio; } } }
    else b[k]=k==='div'?t.checked:['porTurno','descanso'].includes(k)?+t.value:t.value;
    if(k==='porTurno') b.minAuto=false; if(k==='div'&&b.ciclo){ b.ciclo.eq=null; b.minAuto=true; } b.sim=null; rerender(); }
  if(/^ac-(tipo|fecha|desde|hasta)$/.test(i)&&S.ac){ S.ac[i.slice(3)]=t.value; if(i!=='ac-tipo') S.ac.l=null; rerender(); } });
document.addEventListener('keydown',e=>{ if(!S.token&&S.L.paso==='pin'){ if(/^\d$/.test(e.key)) ACT['l-n'](e.key); else if(e.key==='Backspace') ACT['l-borra'](); } if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('.pl>h3,.pl>h4')){ e.preventDefault(); e.target.click(); } });
window.addEventListener('beforeinstallprompt',e=>{ e.preventDefault(); instalar=e; if(S.tab==='ajustes') rerender(); });
let pc=null; window.addEventListener('resize',()=>{ if(E&&pc!==esPC()){ pc=esPC(); rerender(); } });
// ---------- sincronización ----------
const escribiendo=()=>/INPUT|SELECT|TEXTAREA/.test((document.activeElement||{}).tagName||'')||!!trazo||Object.values(S.firmas).some(f=>f.length);
const sincro=()=>{ if(S.token&&!document.hidden&&!S.busy&&!escribiendo()) refrescar(); }; let ult=Date.now();
setInterval(sincro,60000); limpiarNotis(); document.addEventListener('visibilitychange',limpiarNotis); document.addEventListener('visibilitychange',()=>{ if(!document.hidden&&Date.now()-ult>15000){ ult=Date.now(); sincro(); } }); window.addEventListener('online',sincro);
if('serviceWorker'in navigator) { navigator.serviceWorker.register('sw.js').catch(()=>{}); navigator.serviceWorker.addEventListener('message',e=>{ const t=(e.data||{}).ir; if(t&&['hoy','solicitudes','avisosmios'].includes(t)&&S.data){ ACT.tab(t); refrescar(); } }); }
{ const t=new URLSearchParams(location.search).get('ir'); if(['hoy','solicitudes','avisosmios'].includes(t)) S.irA=t; if(t) history.replaceState(history.state,'',location.pathname); }
if(S.token){ try{ const g=JSON.parse(ls.get('estado')||'null'); if(g&&g.cuadrantes&&g.avisos) aplicar(g); }catch(_){} refrescar(); } else if(S.L.cod) codigo(); render();
})();
