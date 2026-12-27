// ===== MOTOR DEL CUADRANTE (configurable: turnos de 24, 12 u 8 h) =====
// Tipos de permiso y su código en el cuadrante
const PERMISOS={paternidad:{n:'Paternidad',l:'PA'},maternidad:{n:'Maternidad',l:'MA'},boda:{n:'Boda',l:'BO'},excedencia:{n:'Excedencia',l:'EC'},curso:{n:'Curso',l:'CU'},examen:{n:'Examen',l:'EX'}};
// Nombre y letra de una incidencia: {n:'Permiso (boda)', l:'BO'}
function etiquetaInc(i){
  if(!i) return {n:'',l:''};
  if(i.tipo==='vacaciones') return {n:'Vacaciones',l:'V'};
  if(i.tipo==='baja') return {n:'Baja',l:'B'};
  if(i.tipo==='presente') return {n:'Presente / tiro',l:'T'};
  const sub=i.tipo==='curso'?'curso':i.subtipo;
  if(sub&&PERMISOS[sub]) return {n:'Permiso ('+PERMISOS[sub].n.toLowerCase()+')',l:PERMISOS[sub].l};
  return {n:'Permiso',l:'P'};
}
// Días hábiles entre dos fechas (sin sábados, domingos ni festivos)
function diasHabiles(de,ha,festivos){
  const f={}; (festivos||[]).forEach(function(x){ f[x]=1; });
  let n=0, t=Date.UTC(+de.slice(0,4),+de.slice(5,7)-1,+de.slice(8,10)); const fin=Date.UTC(+ha.slice(0,4),+ha.slice(5,7)-1,+ha.slice(8,10));
  for(;t<=fin;t+=864e5){ const d=new Date(t), w=d.getUTCDay(), iso=d.toISOString().slice(0,10); if(w!==0&&w!==6&&!f[iso]) n++; }
  return n;
}
// Las vacaciones se piden en días hábiles: empiezan y acaban en uno. finHabil da el último día de n días hábiles
function finHabil(de,n,festivos){ let t=Date.UTC(+de.slice(0,4),+de.slice(5,7)-1,+de.slice(8,10)), d=de; n=Math.max(1,Math.min(200,+n||1)); for(let k=0;k<1000;k++){ d=new Date(t).toISOString().slice(0,10); if(diasHabiles(d,d,festivos)&&--n<=0) break; t+=864e5; } return d; }
function errorVacaciones(de,ha,festivos){
  const mal=function(d){ if(diasHabiles(d,d,festivos)) return ''; const w=new Date(Date.UTC(+d.slice(0,4),+d.slice(5,7)-1,+d.slice(8,10))).getUTCDay(); return w===6?'es sábado':w===0?'es domingo':'es festivo'; };
  const a=mal(de), b=mal(ha); return a?'Las vacaciones no pueden empezar el '+(+de.slice(8))+'/'+de.slice(5,7)+' porque '+a+'. Elige un día hábil.':b?'Las vacaciones no pueden acabar el '+(+ha.slice(8))+'/'+ha.slice(5,7)+' porque '+b+'. Elige un día hábil.':''; }
// Motor con unos cambios nuevos ya aplicados (para simular)
function motorCon(st,sws){
  const ids=sws.map(function(x){return x.id;});
  const otros=(st.cambios||[]).filter(function(c){return ids.indexOf(c.id)<0;});
  return crearMotor(Object.assign({},st,{cambios:otros.concat(sws.map(function(x,k){return Object.assign({},x,{id:x.id||('nuevo'+k),creado:'~'+k,estado:'firmado',anulado:false});}))}));
}
// Problemas de imaginaria NUEVOS (los que no existían antes) que provocan estos cambios: [{id,dia,motivo}]
function problemasImagNuevos(st,sws,hoy){
  const m0=crearMotor(st), D=m0.D, m1=motorCon(st,sws);
  let d1=null,d2=null, ids=[];
  sws.forEach(function(sw){ [sw.fecha,sw.vuelta].forEach(function(x){ if(!x) return; const a=D.add(x,-2), b=D.add(x,2); if(!d1||a<d1) d1=a; if(!d2||b>d2) d2=b; }); [sw.de,sw.a].forEach(function(i){ if(ids.indexOf(i)<0) ids.push(i); }); });
  if(!d1) return []; if(d1<hoy) d1=hoy; if(d2<d1) return [];
  const antes=m0.problemasImag(ids,d1,d2).map(function(p){return p.id+p.dia;});
  return m1.problemasImag(ids,d1,d2).filter(function(p){return antes.indexOf(p.id+p.dia)<0;});
}
// Problemas de imaginaria NUEVOS que provocaría un cambio (lo que ya estaba así no cuenta). Devuelve texto o null.
function problemaImagCambio(st,sw,hoy,nombre){
  const m0=crearMotor(st), D=m0.D;
  const otros=(st.cambios||[]).filter(function(c){return c.id!==sw.id;});
  const m1=crearMotor(Object.assign({},st,{cambios:otros.concat([Object.assign({},sw,{id:sw.id||'nuevo',creado:'~',estado:'firmado',anulado:false})])}));
  const dias=[sw.fecha].concat(sw.vuelta?[sw.vuelta]:[]); let d1=null,d2=null;
  dias.forEach(function(x){ const a=D.add(x,-2), b=D.add(x,2); if(!d1||a<d1) d1=a; if(!d2||b>d2) d2=b; });
  if(d1<hoy) d1=hoy; if(d2<d1) return null;
  const ids=[sw.de,sw.a], antes=m0.problemasImag(ids,d1,d2).map(function(p){return p.id+p.dia;});
  const nuevos=m1.problemasImag(ids,d1,d2).filter(function(p){return antes.indexOf(p.id+p.dia)<0;});
  if(!nuevos.length) return null;
  const corto=function(x){ const mm=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic']; return (+x.slice(8))+' '+mm[+x.slice(5,7)-1]; };
  return nuevos.map(function(p){ return nombre(p.id)+' quedaría de imaginaria el '+corto(p.dia)+' y '+p.motivo; }).join('; ')+'. Para poder hacer este cambio, antes hay que nombrar a otra imaginaria ese día (cambio de imaginaria).';
}
// Núcleos de reacción NUEVOS que dejan mal estos cambios: [{id,dia,motivo}]
function problemasNucleoNuevos(st,sws,hoy){
  const m0=crearMotor(st), D=m0.D, m1=motorCon(st,sws);
  let d1=null,d2=null, ids=[];
  sws.forEach(function(sw){ [sw.fecha,sw.vuelta].forEach(function(x){ if(!x) return; const a=D.add(x,-2), b=D.add(x,2); if(!d1||a<d1) d1=a; if(!d2||b>d2) d2=b; }); [sw.de,sw.a].forEach(function(i){ if(ids.indexOf(i)<0) ids.push(i); }); });
  if(!d1) return []; if(d1<hoy) d1=hoy; if(d2<d1) return [];
  const antes=m0.problemasNucleo(ids,d1,d2).map(function(p){return p.id+p.dia;});
  return m1.problemasNucleo(ids,d1,d2).filter(function(p){return antes.indexOf(p.id+p.dia)<0;});
}
// Comprueba un cambio de núcleo de reacción. Devuelve el motivo por el que no vale, o null.
function errorCambioNucleo(m,sw,nombre){
  const corto=function(x){ const mm=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic']; return (+x.slice(8))+' '+mm[+x.slice(5,7)-1]; };
  const n=m.nucleoOf(sw.fecha); if(!n) return 'El '+corto(sw.fecha)+' no hay núcleo de reacción.';
  if(n.lista.indexOf(sw.de)<0) return nombre(sw.de)+' no está de núcleo de reacción el '+corto(sw.fecha)+'.';
  if(n.lista.indexOf(sw.a)>=0) return nombre(sw.a)+' ya está de núcleo de reacción el '+corto(sw.fecha)+'.';
  const r=m.motivoNoNucleo(sw.a,sw.fecha); if(r) return nombre(sw.a)+' no puede estar de núcleo de reacción el '+corto(sw.fecha)+': '+r+'.';
  return null;
}
// Comprueba un cambio de imaginaria. Devuelve el motivo por el que no vale, o null.
function errorCambioImag(m,sw,nombre){
  const corto=function(x){ const mm=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic']; return (+x.slice(8))+' '+mm[+x.slice(5,7)-1]; };
  const l=m.imagOf(sw.fecha).lista;
  if(l.indexOf(sw.de)<0) return nombre(sw.de)+' no está de imaginaria el '+corto(sw.fecha)+'.';
  if(l.indexOf(sw.a)>=0) return nombre(sw.a)+' ya está de imaginaria el '+corto(sw.fecha)+'.';
  const r=m.motivoNoImag(sw.a,sw.fecha); if(r) return nombre(sw.a)+' no puede estar de imaginaria el '+corto(sw.fecha)+': '+r+'.';
  const nu=m.nucleoOf(sw.fecha); if(nu&&nu.lista.indexOf(sw.a)>=0) return nombre(sw.a)+' está de núcleo de reacción el '+corto(sw.fecha)+'. Antes tiene que cambiar su núcleo con otro compañero.';
  if(sw.vuelta){ const v=m.imagOf(sw.vuelta).lista;
    if(v.indexOf(sw.a)<0) return nombre(sw.a)+' no está de imaginaria el '+corto(sw.vuelta)+'.';
    if(v.indexOf(sw.de)>=0) return nombre(sw.de)+' ya está de imaginaria el '+corto(sw.vuelta)+'.';
    const r2=m.motivoNoImag(sw.de,sw.vuelta); if(r2) return nombre(sw.de)+' no puede estar de imaginaria el '+corto(sw.vuelta)+': '+r2+'.'; }
  return null;
}
// Completa un sistema de turnos y calcula sus franjas
function normSistema(s){
  const cic=s.ciclo&&/^[MTNL]{2,42}$/.test(s.ciclo.p||'')?s.ciclo:null; if(cic) s=Object.assign({},s,{horas:8});
  const horas=[8,12,24].indexOf(+s.horas)>=0?+s.horas:24, a=String(s.inicio||'08:00').split(':'), h0=(+a[0]||0)+(+a[1]||0)/60, n=24/horas, franjas=[];
  const nombres={1:['Guardia'],2:['Día','Noche'],3:['Mañana','Tarde','Noche']}[n];
  const hh=function(x){ x=((x%24)+24)%24; const m=Math.round((x%1)*60); return String(Math.floor(x)).padStart(2,'0')+':'+String(m).padStart(2,'0'); };
  for(let i=0;i<n;i++) franjas.push({n:nombres[i],ini:h0+i*horas,h:horas,de:hh(h0+i*horas),a:hh(h0+(i+1)*horas)});
  const r={desde:s.desde||'0000-01-01',horas:horas,inicio:hh(h0),porTurno:Math.max(1,+s.porTurno||4),descanso:Math.max(0,+s.descanso||0),imaginaria:s.imaginaria!==false,navidad:s.navidad!==false,franjas:franjas};
  if(cic){ r.navidad=false; r.ciclo={p:cic.p,ini:cic.ini,eq:cic.eq||{},min:Math.max(1,+cic.min||1)}; }
  return r;
}
// ----- turno americano: cada persona repite un ciclo de mañanas, tardes, noches y libres (M, T, N, L) -----
// Número de equipos: el menor con el que cada día se cubren por igual la mañana, la tarde y la noche (o ninguna, si ese día no hay servicio)
function equiposCiclo(p){
  const L=p.length, tot={}; p.split('').forEach(function(l){ if(l!=='L') tot[l]=(tot[l]||0)+1; });
  for(let E=1;E<=L;E++){ if(L%E) continue; const paso=L/E; let ok=true;
    for(let r=0;r<paso&&ok;r++){ const n={}; for(let t=0;t<E;t++){ const l=p[r+t*paso]; n[l]=(n[l]||0)+1; } const v=Object.keys(tot).map(function(l){return (n[l]||0)/tot[l];}); if(v.some(function(x){return x!==v[0];})) ok=false; }
    if(ok) return E; }
  return L;
}
// Reparte a la gente en equipos respetando los que ya tienen; los nuevos van al equipo con menos personas
function repartirEquipos(orden,E,eq){
  const o={}, n=Array.from({length:E},function(){return 0;}), hay=eq&&orden.some(function(id){return eq[id]>=0&&eq[id]<E;});
  orden.forEach(function(id,i){ const t=hay?eq[id]:Math.floor(i*E/orden.length); if(t>=0&&t<E){ o[id]=t; n[t]++; } });
  orden.forEach(function(id){ if(o[id]===undefined){ const t=n.indexOf(Math.min.apply(null,n)); o[id]=t; n[t]++; } });
  return o;
}
// Personas por turno que salen con ese reparto: {min,max}
function porTurnoCiclo(p,orden,eq){
  const E=equiposCiclo(p), paso=p.length/E, n=Array.from({length:E},function(){return 0;}); orden.forEach(function(id){ n[eq[id]]++; }); let min=Infinity, max=0;
  for(let r=0;r<p.length;r++) ['M','T','N'].forEach(function(l){ if(p.indexOf(l)<0) return; let s=0, hay=false; for(let t=0;t<E;t++) if(p[(r+t*paso)%p.length]===l){ s+=n[t]; hay=true; } if(!hay) return; if(s<min) min=s; if(s>max) max=s; });
  return {min:min===Infinity?0:min,max:max};
}
function crearMotor(st){
  st=st||{};
  var D={
    p:function(s){ if(s instanceof Date) return Date.UTC(s.getFullYear(),s.getMonth(),s.getDate()); if(typeof s==='number') return s; var a=String(s==null?'':s).slice(0,10).split('-').map(Number);return Date.UTC(a[0],(a[1]||1)-1,a[2]||1);},
    s:function(t){return new Date(t).toISOString().slice(0,10);},
    add:function(s,n){return D.s(D.p(s)+n*864e5);},
    dow:function(s){return new Date(D.p(s)).getUTCDay();},
    dim:function(y,m){return new Date(Date.UTC(y,m,0)).getUTCDate();}
  };
  const BLOQ={vacaciones:'vacaciones',baja:'baja',permiso:'permiso',curso:'curso'};
  // Orden de la rotación. ordenHist guarda los órdenes anteriores con el último día en que valían: [{hasta,orden}]
  const ordenAct=(st.orden||[]).slice();
  const tramos=(st.ordenHist||[]).filter(function(t){return t&&t.hasta&&Array.isArray(t.orden)&&t.orden.length;}).sort(function(a,b){return a.hasta<b.hasta?-1:1;});
  function ordenDe(d){ for(const t of tramos){ if(d<=t.hasta) return t.orden; } return ordenAct; }
  // Sistemas de turno: [{desde,horas:24|12|8,inicio:'08:00',porTurno,descanso(h),imaginaria}]. Cada uno vale desde su fecha.
  const SIS=(st.sistemas&&st.sistemas.length?st.sistemas:[{desde:'0000-01-01'}]).map(normSistema).sort(function(a,b){return a.desde<b.desde?-1:1;});
  function sistemaDe(d){ let s=SIS[0]; for(const x of SIS){ if(x.desde<=d) s=x; } return s; }
  function huecos(d){ const s=sistemaDe(d); return s.franjas.length*s.porTurno; }
  // Hora absoluta (h) de inicio y fin del puesto i del día d
  function tramoH(d,i){ const s=sistemaDe(d), f=s.franjas[Math.min(s.franjas.length-1,Math.floor(i/s.porTurno))], t=D.p(d)/36e5+f.ini; return {ini:t,fin:t+f.h}; }
  // Servicios en otros cuadrantes con prioridad: {personaId:[{ini,fin}]}
  const EXT=st.externo||{};
  function chocaExterno(mid,t,desc){ return (EXT[mid]||[]).some(function(e){return t.ini<e.fin+desc&&e.ini<t.fin+desc;}); }
  // Solo cuentan las incidencias aprobadas y los cambios firmados por los dos (o hechos por un Master)
  const incOk=(st.inc||[]).filter(function(i){return !i.estado||i.estado==='aprobada';});
  const incBy={}; incOk.forEach(function(i){ (incBy[i.miembroId]=incBy[i.miembroId]||[]).push(i); });
  const vigentes=(st.cambios||[]).filter(function(c){return !c.anulado&&(!c.estado||c.estado==='firmado');}).sort(function(a,b){return (a.creado||'')<(b.creado||'')?-1:1;});
  const swaps=vigentes.filter(function(c){return c.tipo!=='imaginaria'&&c.tipo!=='nucleo';});
  // Cambios de núcleo de reacción: se cambia el núcleo de un día entre dos personas
  const swNuc=vigentes.filter(function(c){return c.tipo==='nucleo';});
  const FIJO=st.nucleoFijo&&st.nucleoFijo.dias?st.nucleoFijo:null;
  // Cambios de imaginaria: se cambia la imaginaria de un día entre dos personas, sin tocar las guardias
  const swImag=vigentes.filter(function(c){return c.tipo==='imaginaria';});
  const ed=st.ed||{}, nav=st.navidad||{}, bloq=st.bloqueos||{};
  // Coberturas: la imaginaria entra a cubrir una ausencia y no hace su siguiente guardia (se reordena el cuadrante)
  const cobs=(st.coberturas||[]).slice().sort(function(a,b){return a.fecha<b.fecha?-1:a.fecha>b.fecha?1:0;});
  const cobDia={}; cobs.forEach(function(c){ (cobDia[c.fecha]=cobDia[c.fecha]||[]).push(c); });
  let saltos={}, saltoDe={}, ult={};
  const maxS=function(a,b){return a>b?a:b;};
  function unavail(mid,d){
    const l=incBy[mid]; if(!l) return null;
    for(const i of l){ if(BLOQ[i.tipo]&&i.desde<=d&&d<=(i.hasta||i.desde)) return etiquetaInc(i).n.toLowerCase(); }
    const man=D.add(d,1);
    for(const i of l){ if(i.tipo==='vacaciones'&&i.desde===man) return 'víspera de vacaciones'; }
    return null;
  }
  // Ausencia aprobada ese mismo día (vacaciones, permiso o baja): exime de todos los servicios. Devuelve el nombre o null
  function ausente(id,d){ for(const i of incBy[id]||[]) if(BLOQ[i.tipo]&&i.desde<=d&&d<=(i.hasta||i.desde)) return etiquetaInc(i).n.toLowerCase(); return null; }
  function xmasStart(Y){ if(nav[Y]&&/^\d{4}-\d{2}-\d{2}$/.test(String(nav[Y]))) return String(nav[Y]); const d24=Y+'-12-24'; return D.add(d24,-((D.dow(d24)+6)%7)); }
  function xmasInfo(d){ if(!sistemaDe(d).navidad) return null; const y=+d.slice(0,4); for(const Y of [y,y-1]){ const s=xmasStart(Y); if(d>=s&&d<=D.add(s,13)) return {Y:Y,block:d<=D.add(s,6)?1:2,start:s}; } return null; }
  // Toma los siguientes disponibles hasta llenar los puestos del día; los no disponibles se saltan y el orden sigue.
  function pick(list,ptr,d,sombra){
    const L=list.length, picked=[], skipped=[], N=huecos(d), desc=sistemaDe(d).descanso; if(!L) return {picked:picked,skipped:skipped,next:0};
    let last=-1;
    for(let k=0;k<L&&picked.length<N;k++){ const idx=(ptr+k)%L, mid=list[idx]; let r=unavail(mid,d);
      if(!r&&!sombra){ const t=tramoH(d,picked.length); if(chocaExterno(mid,t,desc)) r='no disponible'; else if(desc&&ult[mid]!=null&&t.ini-ult[mid]<desc) r='descanso mínimo de '+desc+' h'; }
      if(r) skipped.push({id:mid,motivo:r});
      else if(!sombra&&saltos[mid]>0){ saltos[mid]--; skipped.push({id:mid,motivo:'cubrió como imaginaria el '+saltoDe[mid].slice(8)+'/'+saltoDe[mid].slice(5,7)+', no le toca esta'}); last=idx; }
      else {picked.push(mid); last=idx;} }
    return {picked:picked,skipped:skipped,next:last<0?ptr:(last+1)%L};
  }
  // Turno americano: cada uno hace lo que le toca en su ciclo; si falta, su puesto no lo ocupa otro
  function pickCiclo(d){
    const s=sistemaDe(d), c=s.ciclo, L=c.p.length, E=equiposCiclo(c.p), k=Math.round((D.p(d)-D.p(c.ini))/864e5), base=Array.from({length:huecos(d)},function(){return null;}), skipped=[];
    ordenDe(d).forEach(function(id){ const e=c.eq[id]; if(!(e>=0&&e<E)) return; const l=c.p[(((k+e*L/E)%L)+L)%L], b='MTN'.indexOf(l); if(b<0) return;
      let i=b*s.porTurno; while(i<(b+1)*s.porTurno&&base[i]) i++;
      let r=unavail(id,d); const t=tramoH(d,b*s.porTurno);
      if(!r&&chocaExterno(id,t,s.descanso)) r='no disponible'; if(!r&&ult[id]!=null&&t.ini<ult[id]) r='sale de otro turno'; if(!r&&i>=(b+1)*s.porTurno) r='turno completo';
      if(r) skipped.push({id:id,motivo:r}); else base[i]=id; });
    return {base:base,skipped:skipped};
  }
  // Puestos vacíos que no hacen falta (por encima del mínimo del turno americano)
  function sobraDe(d,fin){ const s=sistemaDe(d); if(!s.ciclo) return null; const o=[], L=s.ciclo.p.length, E=equiposCiclo(s.ciclo.p), k=Math.round((D.p(d)-D.p(s.ciclo.ini))/864e5), hoy={}; for(let e=0;e<E;e++) hoy[s.ciclo.p[(((k+e*L/E)%L)+L)%L]]=1; s.franjas.forEach(function(f,b){ const ids=fin.slice(b*s.porTurno,(b+1)*s.porTurno), usa=hoy['MTN'[b]]; let falta=usa?Math.max(0,s.ciclo.min-ids.filter(Boolean).length):0; ids.forEach(function(id){ if(id) o.push(false); else if(falta>0){ falta--; o.push(false); } else o.push(true); }); }); return o; }
  let cache=null, fm={}, dm={}, im={}, nuc=null;
  // Núcleo de reacción (localizada): 4 por día, en orden de antigüedad, saltando a quien tiene otro servicio o permiso
  const NUC=st.nucleo&&st.nucleo.desde&&st.nucleo.hasta?st.nucleo:null;
  function sched(end){
    end=maxS(end,st.horizonte||end);
    if(cache&&cache.end>=end) return cache.res;
    const res={days:{},groups:{}};
    let orden=st.ancla&&st.ancla.fecha?ordenDe(st.ancla.fecha):ordenAct, n=orden.length;
    if(n&&st.ancla&&st.ancla.fecha){
      let ptr=Math.max(0,orden.indexOf(st.ancla.miembroId))%n, d=st.ancla.fecha, guard=0;
      const rot=function(list,p){ return list.map(function(_,k){return list[(p+k)%list.length];}); };
      const primero=function(list,sig){ for(const id of (sig||[])){ const i=list.indexOf(id); if(i>=0) return i; } return -1; };
      res.finMes={}; res.sig={}; saltos={}; saltoDe={}; ult={};
      while(d<=end&&guard++<40000){
        // Cambio de orden a partir de este día: la rotación sigue por quien tocaba entrar, con el orden nuevo
        const od=ordenDe(d);
        if(od!==orden){ const sig=rot(orden,ptr); orden=od; n=orden.length; const i=primero(orden,sig); ptr=i>=0?i:0; if(!n){ d=D.add(d,1); continue; } }
        res.sig[d]=rot(orden,ptr); // quién toca, en orden, al empezar el día
        const mes=d.slice(0,7), bq=bloq[mes], snap=bq&&bq.dias&&bq.dias[d];
        const ultimo=D.add(d,1).slice(0,7)!==mes;
        if(snap){
          // Mes bloqueado: el turno se toma tal cual se guardó al bloquearlo
          res.days[d]={d:d,tipo:snap.tipo||'normal',base:Array.from({length:Math.max(huecos(d),snap.base.length)},function(_,i){return snap.base[i]||null;}),skipped:snap.skipped||[],xmas:xmasInfo(d),bloqueado:true};
          res.days[d].base.forEach(function(id,i){ if(id) ult[id]=tramoH(d,i).fin; });
          if(bq.grupos) Object.keys(bq.grupos).forEach(function(Y){ const G=bq.grupos[Y]; if(!res.groups[Y]) res.groups[Y]={A:G.A.slice(),B:G.B.slice(),pa:0,pb:0,start:G.start}; });
          if(ultimo||!bq.dias[D.add(d,1)]){
            // al acabar el mes, la rotación sigue por quien tocaba entrar (si sigue en la lista)
            const i=primero(orden,bq.sig); if(i>=0) ptr=i;
            if(bq.grupos) Object.keys(bq.grupos).forEach(function(Y){ const G=bq.grupos[Y], A=G.A.filter(function(x){return orden.indexOf(x)>=0;}), B=G.B.filter(function(x){return orden.indexOf(x)>=0;});
              res.groups[Y]={A:A,B:B,pa:Math.max(0,primero(A,G.sigA)),pb:Math.max(0,primero(B,G.sigB)),start:G.start}; });
            res.finMes[mes]={sig:bq.sig||rot(orden,ptr),grupos:bq.grupos||null};
          }
          d=D.add(d,1); continue;
        }
        const x=xmasInfo(d), cic=sistemaDe(d).ciclo?pickCiclo(d):null; let r, tipo='normal';
        if(cic) r={picked:cic.base,skipped:cic.skipped};
        else if(x){
          let g=res.groups[x.Y];
          if(!g){ const rot=orden.map(function(_,k){return orden[(ptr+k)%n];}), h=Math.ceil(n/2); g=res.groups[x.Y]={A:rot.slice(0,h),B:rot.slice(h),pa:0,pb:0,start:x.start}; }
          const k=x.block===1?'pa':'pb', grp=x.block===1?g.A:g.B;
          r=pick(grp,g[k],d); g[k]=r.next; tipo='nav'+x.block;
          ptr=pick(orden,ptr,d,true).next; // el cuadrante corrido sigue avanzando en la sombra
        } else { r=pick(orden,ptr,d); ptr=r.next; }
        const base=r.picked.slice(); while(base.length<huecos(d)) base.push(null);
        r.picked.forEach(function(id,i){ if(id) ult[id]=tramoH(d,i).fin; });
        res.days[d]={d:d,tipo:tipo,base:base,skipped:r.skipped,xmas:x};
        if(!cic) (cobDia[d]||[]).forEach(function(c){ saltos[c.cubre]=(saltos[c.cubre]||0)+1; saltoDe[c.cubre]=d; });
        if(ultimo){
          const gr={}; let hay=false;
          Object.keys(res.groups).forEach(function(Y){ const g=res.groups[Y]; if(g.start&&D.add(g.start,13)>d){ gr[Y]={A:g.A.slice(),B:g.B.slice(),sigA:rot(g.A,g.pa),sigB:rot(g.B,g.pb),start:g.start}; hay=true; } });
          res.finMes[mes]={sig:rot(orden,ptr),grupos:hay?gr:null};
        }
        d=D.add(d,1);
      }
    }
    cache={end:end,res:res}; fm={}; dm={}; im={}; nuc=null; nf={};
    return res;
  }
  function finalOf(d){
    if(Object.prototype.hasOwnProperty.call(fm,d)) return fm[d];
    const b=sched(d).days[d]; if(!b){ fm[d]=null; return null; }
    const e=ed[d];
    const fin=e?b.base.map(function(_,i){return (e.miembros&&e.miembros[i])||null;}):b.base.slice();
    const origen=fin.map(function(){return null;});
    (cobDia[d]||[]).forEach(function(c){ const i=fin.indexOf(c.ausente); if(i>=0&&fin.indexOf(c.cubre)<0){ fin[i]=c.cubre; origen[i]={tipo:'cobertura',por:c.ausente,cob:c}; } });
    const aplicados=[];
    for(const sw of swaps){
      // Si el puesto ya venía de otro cambio, se guarda la cadena (cambio triple o más)
      const cad=function(prev,por){ return prev?(prev.cadena||[prev.por]).concat([por]):null; };
      if(sw.fecha===d){ const i=fin.indexOf(sw.de); if(i>=0&&fin.indexOf(sw.a)<0){ const pv=origen[i]; fin[i]=sw.a; aplicados.push(sw.id); origen[i]={tipo:'cambio',por:sw.de,sw:sw,cadena:cad(pv,sw.de)}; } }
      if(sw.vuelta===d){ const i=fin.indexOf(sw.a); if(i>=0&&fin.indexOf(sw.de)<0){ const pv=origen[i]; fin[i]=sw.de; aplicados.push(sw.id); origen[i]={tipo:'vuelta',por:sw.a,sw:sw,cadena:cad(pv,sw.a)}; } }
    }
    fm[d]={b:b,fin:fin,origen:origen,editado:!!e,aplicados:aplicados};
    return fm[d];
  }
  // Imaginaria de un día: por defecto los que entran de guardia al día siguiente, con los cambios de imaginaria aplicados
  function imagOf(d){
    if(Object.prototype.hasOwnProperty.call(im,d)) return im[d];
    const next=sistemaDe(D.add(d,1)).imaginaria?finalOf(D.add(d,1)):null; const lista=next?next.fin.filter(function(x){return !!x;}):[]; const origen=lista.map(function(){return null;}), aplicados=[];
    for(const sw of swImag){
      if(sw.fecha===d){ const i=lista.indexOf(sw.de); if(i>=0&&lista.indexOf(sw.a)<0){ lista[i]=sw.a; origen[i]={tipo:'cambio',por:sw.de,sw:sw}; aplicados.push(sw.id); } }
      if(sw.vuelta===d){ const i=lista.indexOf(sw.a); if(i>=0&&lista.indexOf(sw.de)<0){ lista[i]=sw.de; origen[i]={tipo:'vuelta',por:sw.a,sw:sw}; aplicados.push(sw.id); } }
    }
    im[d]={lista:lista,origen:origen,aplicados:aplicados}; return im[d];
  }
  // ¿Sale de guardia el día d? (su turno de la víspera termina ya entrado el día d)
  function saleDe(id,d){ const v=D.add(d,-1), a=finalOf(v); if(!a) return false; const i=a.fin.indexOf(id); return i>=0&&tramoH(v,i).fin>D.p(d)/36e5; }
  // ¿Por qué no puede esta persona estar de imaginaria el día d? (saliente de guardia, de guardia, vacaciones, baja o permiso)
  function motivoNoImag(id,d){
    const f=finalOf(d);
    if(saleDe(id,d)) return 'sale de guardia ese día';
    if(f&&f.fin.indexOf(id)>=0) return 'está de guardia ese día';
    const l=incBy[id]||[];
    for(const i of l){ if(BLOQ[i.tipo]&&i.desde<=d&&d<=(i.hasta||i.desde)) return 'está de '+etiquetaInc(i).n.toLowerCase(); }
    return null;
  }
  // Imaginarias que no cumplen las reglas para estas personas entre dos fechas: [{id,dia,motivo}]
  function problemasImag(ids,d1,d2){
    const out=[]; for(let d=d1;d<=d2;d=D.add(d,1)){ const l=imagOf(d).lista; ids.forEach(function(id){ if(l.indexOf(id)>=0){ const m=motivoNoImag(id,d); if(m) out.push({id:id,dia:d,motivo:m}); } }); } return out;
  }
  // ¿Por qué no puede estar de núcleo de reacción el día d?
  function motivoNoNucleo(id,d){
    const f=finalOf(d);
    if(f&&f.fin.indexOf(id)>=0) return 'está de guardia';
    if(saleDe(id,d)) return 'sale de guardia';
    if(imagOf(d).lista.indexOf(id)>=0) return 'está de imaginaria';
    const l=incBy[id]||[];
    for(const i of l){ if(BLOQ[i.tipo]&&i.desde<=d&&d<=(i.hasta||i.desde)) return 'está de '+etiquetaInc(i).n.toLowerCase(); }
    return null;
  }
  function calcNucleo(){
    if(nuc) return nuc;
    if(!NUC) return (nuc={});
    sched(D.add(NUC.hasta,1)); const out={};
    const n=Math.max(1,+NUC.n||4); let ptr=0, ordAnt=null;
    for(let d=NUC.desde; d<=NUC.hasta; d=D.add(d,1)){
      if(!finalOf(d)) continue;
      const ord=ordenDe(d); if(ordAnt&&ord!==ordAnt){ const sig=ordAnt.map(function(_,k){return ordAnt[(ptr+k)%ordAnt.length];}); ptr=0; for(const id of sig){ const i=ord.indexOf(id); if(i>=0){ ptr=i; break; } } } ordAnt=ord;
      // en las semanas de Navidad el núcleo lo hace la mitad que libra esa semana
      const x=xmasInfo(d); let validos=null;
      if(x){ const g=sched(d).groups[x.Y]; if(g) validos=x.block===1?g.B:g.A; }
      const L=ord.length, lista=[], saltados=[]; let last=-1;
      for(let k=0;k<L&&lista.length<n;k++){ const idx=(ptr+k)%L, id=ord[idx];
        if(validos&&validos.indexOf(id)<0) continue;
        const m=motivoNoNucleo(id,d); if(m){ saltados.push({id:id,motivo:m}); continue; }
        lista.push(id); last=idx; }
      if(last>=0) ptr=(last+1)%L;
      out[d]={lista:lista,saltados:saltados};
    }
    nuc=out; return nuc;
  }
  // Núcleo de un día: el fijado al activarlo (o el calculado) con los cambios de núcleo aplicados
  let nf={};
  function nucleoOf(d){
    if(Object.prototype.hasOwnProperty.call(nf,d)) return nf[d];
    let base=null;
    if(FIJO){ if(FIJO.dias[d]) base={lista:FIJO.dias[d].slice(),saltados:[]}; }
    else { const c=calcNucleo()[d]; if(c) base={lista:c.lista.slice(),saltados:c.saltados}; }
    if(!base){ nf[d]=null; return null; }
    const lista=base.lista, origen=lista.map(function(){return null;}), aplicados=[];
    for(const sw of swNuc){ if(sw.fecha===d){ const i=lista.indexOf(sw.de); if(i>=0&&lista.indexOf(sw.a)<0){ lista[i]=sw.a; origen[i]={tipo:'cambio',por:sw.de,sw:sw}; aplicados.push(sw.id); } } }
    nf[d]={lista:lista,origen:origen,aplicados:aplicados,saltados:base.saltados}; return nf[d];
  }
  // Núcleos que no cumplen las reglas para estas personas entre dos fechas
  function problemasNucleo(ids,d1,d2){
    const out=[]; for(let d=d1;d<=d2;d=D.add(d,1)){ const n=nucleoOf(d); if(!n) continue; ids.forEach(function(id){ if(n.lista.indexOf(id)>=0){ const m=motivoNoNucleo(id,d); if(m) out.push({id:id,dia:d,motivo:m}); } }); } return out;
  }
  // Núcleo calculado sin fijar (para fijarlo al activarlo)
  function nucleoCalculado(){ const c=calcNucleo(), o={}; Object.keys(c).forEach(function(d){ o[d]=c[d].lista.slice(); }); return o; }
  // Reparte los puestos del día en sus franjas horarias
  function franjasDe(d,fin){ const s=sistemaDe(d); return s.franjas.map(function(f,k){ return {n:f.n,de:f.de,a:f.a,h:f.h,desde:k*s.porTurno,ids:fin.slice(k*s.porTurno,(k+1)*s.porTurno)}; }); }
  // Servicios ya asignados entre dos fechas, para que otro cuadrante los respete
  function ocupacion(d1,d2){ const o={}; for(let d=d1;d<=d2;d=D.add(d,1)){ const f=finalOf(d); if(f) f.fin.forEach(function(id,i){ if(id) (o[id]=o[id]||[]).push(tramoH(d,i)); }); } return o; }
  // Personas a las que les queda menos descanso del mínimo entre dos servicios
  function faltaDescanso(d1,d2){ const o=ocupacion(D.add(d1,-1),d2), out=[]; Object.keys(o).forEach(function(id){ const l=o[id].sort(function(a,b){return a.ini-b.ini;}); for(let i=1;i<l.length;i++){ const dd=D.s(Math.floor(l[i].ini/24)*864e5), m=sistemaDe(dd).descanso; if(l[i].ini-l[i-1].fin<m) out.push({id:id,dia:dd,horas:l[i].ini-l[i-1].fin}); } }); return out; }
  function dia(d){
    if(Object.prototype.hasOwnProperty.call(dm,d)) return dm[d];
    const f=finalOf(d); if(!f){ dm[d]=null; return null; }
    const avisos=[]; f.fin.forEach(function(id){ if(id){ const u=unavail(id,d); if(u) avisos.push({id:id,motivo:u}); } });
        // Imaginaria: el equipo que entra de guardia al día siguiente (con los cambios de imaginaria)
    const io=imagOf(d), imaginaria=io.lista;
    const pres=incOk.filter(function(i){return i.tipo==='presente'&&i.desde<=d&&d<=(i.hasta||i.desde)&&!ausente(i.miembroId,d);}).map(function(p){
      let conf=null;
      if(f.fin.indexOf(p.miembroId)>=0) conf='está de guardia';
      else if(imaginaria.indexOf(p.miembroId)>=0) conf='está de imaginaria';
      else if(saleDe(p.miembroId,d)) conf='sale de guardia';
      return Object.assign({},p,{conf:conf});
    });
    dm[d]={franjas:franjasDe(d,f.fin),d:d,tipo:f.b.tipo,xmas:f.b.xmas,base:f.b.base,skipped:f.b.skipped,fin:f.fin,origen:f.origen,editado:f.editado,edicion:f.editado?{motivo:ed[d].motivo||'',autor:ed[d].autor||'',miembros:ed[d].miembros}:null,bloqueado:!!f.b.bloqueado,avisos:avisos,pres:pres,imaginaria:imaginaria,imagOrigen:io.origen,nucleo:(nucleoOf(d)||{lista:[]}).lista,nucleoOrigen:(nucleoOf(d)||{origen:[]}).origen};
    const so=sobraDe(d,f.fin); if(so) dm[d].sobra=so;
    return dm[d];
  }
  // Notas de cambio de un día: {personaId: {t:texto, triple:bool}}. nombre(id) devuelve el nombre a mostrar.
  function notasCambio(d,nombre){
    const f=finalOf(d), out={}; if(!f) return out;
    const corto=function(x){ const m=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic']; return (+x.slice(8))+' '+m[+x.slice(5,7)-1]; };
    f.origen.forEach(function(o,i){
      if(!o) return; const quien=f.fin[i], sw=o.sw;
      if(o.tipo==='cobertura'){ const mt=o.cob.motivo?' Motivo: '+o.cob.motivo:'';
        out[quien]={t:'Entra de imaginaria a cubrir a '+nombre(o.por)+' el '+corto(d)+'. No hace su siguiente guardia y el cuadrante se reordena.'+mt,triple:false};
        out[o.por]={t:'Ausente el '+corto(d)+': le cubre '+nombre(quien)+' (imaginaria).'+mt,triple:false}; return; }
      if(o.cadena){
        const ruta=o.cadena.concat([quien]).map(nombre).join(' → ');
        out[quien]={t:'Cambio triple: '+ruta+'. Hace la guardia del '+corto(d)+', que era de '+nombre(o.cadena[0])+'.',triple:true};
        o.cadena.forEach(function(p,k){ out[p]={t:'Cambio triple ('+ruta+'): '+(k===0?'cedió':'recibió y volvió a cambiar')+' la guardia del '+corto(d)+'. La hace '+nombre(quien)+'.',triple:true}; });
        return;
      }
      // cambio enlazado con otro (se resolvió un solape cambiando antes otra guardia): también es triple
      const otro=sw.enlace?(st.cambios||[]).find(function(c){return c.id===sw.enlace;}):null;
      const tri=!!sw.enlace, extra=otro?' · Cambio triple, enlazado con el cambio de '+nombre(otro.de)+' y '+nombre(otro.a)+' del '+corto(otro.fecha):(tri?' · Cambio triple':'');
      if(o.tipo==='cambio'){
        out[quien]={t:'Cambio con '+nombre(o.por)+': hace su guardia del '+corto(d)+(sw.vuelta?' y '+nombre(o.por)+' le devuelve la del '+corto(sw.vuelta):' (sin devolución)')+extra,triple:tri};
        out[o.por]={t:'Cede su guardia del '+corto(d)+' a '+nombre(quien)+(sw.vuelta?'; la recupera el '+corto(sw.vuelta):'')+extra,triple:tri};
      } else {
        out[quien]={t:'Devolución del cambio con '+nombre(o.por)+': hace su guardia del '+corto(d)+' porque le cubrió la del '+corto(sw.fecha)+extra,triple:tri};
        out[o.por]={t:'Le devuelve '+nombre(quien)+' el cambio: su guardia del '+corto(d)+' la hace '+nombre(quien)+extra,triple:tri};
      }
    });
    // Cambios de imaginaria de este día
    const io=imagOf(d);
    const juntar=function(id,t){ if(out[id]) out[id]={t:out[id].t+'\n'+t,triple:out[id].triple,edicion:out[id].edicion,cambio:out[id].cambio}; else out[id]={t:t,triple:false,imag:true}; };
    const no=nucleoOf(d);
    if(no) no.origen.forEach(function(o,i){ if(!o) return; const quien=no.lista[i];
      juntar(quien,'Núcleo de reacción por cambio con '+nombre(o.por)+': hace su núcleo del '+corto(d)); juntar(o.por,'Cede su núcleo de reacción del '+corto(d)+' a '+nombre(quien)); });
    io.origen.forEach(function(o,i){ if(!o) return; const quien=io.lista[i], sw=o.sw;
      if(o.tipo==='cambio'){ juntar(quien,'Imaginaria por cambio con '+nombre(o.por)+': hace su imaginaria del '+corto(d)+(sw.vuelta?' y '+nombre(o.por)+' le devuelve la del '+corto(sw.vuelta):' (sin devolución)')); juntar(o.por,'Cede su imaginaria del '+corto(d)+' a '+nombre(quien)+(sw.vuelta?'; la recupera el '+corto(sw.vuelta):'')); }
      else { juntar(quien,'Devolución del cambio de imaginaria con '+nombre(o.por)+': hace su imaginaria del '+corto(d)); juntar(o.por,'Le devuelve '+nombre(quien)+' el cambio de imaginaria: su imaginaria del '+corto(d)+' la hace '+nombre(quien)); } });
    // Cambios hechos a mano por un Master, con su motivo
    const e=ed[d];
    if(e){
      const antes=f.b.base.filter(Boolean), ahora=(e.miembros||[]).filter(Boolean), mot=e.motivo?': '+e.motivo:'', por=e.autor?' por '+nombre(e.autor):'';
      const poner=function(id,t){ if(out[id]) out[id]={t:out[id].t+'\n'+t,triple:out[id].triple,edicion:true,cambio:!out[id].edicion||out[id].cambio}; else out[id]={t:t,triple:false,edicion:true}; };
      ahora.forEach(function(id){ if(antes.indexOf(id)<0) poner(id,'Puesto de guardia a mano'+por+' el '+corto(d)+mot); });
      antes.forEach(function(id){ if(ahora.indexOf(id)<0) poner(id,'Quitado de la guardia a mano'+por+' el '+corto(d)+mot); });
    }
    return out;
  }
  // ¿Por qué no puede hacer presente o tiro el día d? (guardia, saliente, imaginaria, vacaciones, baja, permiso o ya lo tiene)
  function conflictoPresente(id,d){
    const f=finalOf(d);
    if(f&&f.fin.indexOf(id)>=0) return 'está de guardia';
    if(saleDe(id,d)) return 'sale de guardia';
    if(imagOf(d).lista.indexOf(id)>=0) return 'está de imaginaria';
    const l=incBy[id]||[];
    for(const i of l){ if(i.tipo!=='presente'&&BLOQ[i.tipo]&&i.desde<=d&&d<=(i.hasta||i.desde)) return 'está de '+etiquetaInc(i).n.toLowerCase(); }
    for(const i of l){ if(i.tipo==='presente'&&i.desde<=d&&d<=(i.hasta||i.desde)) return 'ya tiene presente / tiro'; }
    return null;
  }
  // ¿Tiene esta persona guardia el día anterior o el siguiente? Devuelve el día en conflicto o null
  function seguida(id,d){
    const a=finalOf(D.add(d,-1)), b=finalOf(D.add(d,1));
    if(a&&a.fin.indexOf(id)>=0) return D.add(d,-1);
    if(b&&b.fin.indexOf(id)>=0) return D.add(d,1);
    return null;
  }
  // Foto del cuadrante base de un mes, para bloquearlo
  function fotoMes(mes){
    const y=+mes.slice(0,4), m=+mes.slice(5,7), n=D.dim(y,m), fin=mes+'-'+String(n).padStart(2,'0');
    const res=sched(fin), dias={}; let hay=false;
    for(let i=1;i<=n;i++){ const d=mes+'-'+String(i).padStart(2,'0'), b=res.days[d]; if(b){ dias[d]={base:b.base.slice(),skipped:b.skipped,tipo:b.tipo}; hay=true; } }
    if(!hay) return null;
    const fm=res.finMes&&res.finMes[mes];
    return {dias:dias,sig:fm?fm.sig:[],grupos:fm?fm.grupos:null};
  }
  return {tramoH:tramoH,sistemaDe:sistemaDe,ocupacion:ocupacion,faltaDescanso:faltaDescanso,D:D,fotoMes:fotoMes,sched:sched,finalOf:finalOf,dia:dia,unavail:unavail,ausente:ausente,xmasStart:xmasStart,xmasInfo:xmasInfo,notasCambio:notasCambio,seguida:seguida,conflictoPresente:conflictoPresente,imagOf:imagOf,nucleoOf:nucleoOf,motivoNoNucleo:motivoNoNucleo,problemasNucleo:problemasNucleo,nucleoCalculado:nucleoCalculado,motivoNoImag:motivoNoImag,problemasImag:problemasImag,ordenDe:ordenDe};
}
// Divide un cuadrante en dos a partir de un día. idsB: quiénes pasan al segundo. La rotación de cada parte sigue por quien tocaba.
function dividirCuadrante(st,desde,idsB,sisA,sisB){
  const m=crearMotor(st), D=m.D, hasta=D.add(desde,-1), sig=m.sched(desde).sig[desde]||(st.orden||[]), orden=m.ordenDe(desde);
  const enB=function(id){return idsB.indexOf(id)>=0;}, oB=orden.filter(enB), oA=orden.filter(function(x){return !enB(x);});
  if(!oA.length||!oB.length) throw new Error('Cada cuadrante necesita al menos una persona.');
  const conSis=function(s){ const l=(st.sistemas&&st.sistemas.length?st.sistemas:[{desde:'0000-01-01'}]).filter(function(x){return (x.desde||'')<desde;}); return s?l.concat([Object.assign({},s,{desde:desde})]):l; };
  const hist=(st.ordenHist||[]).filter(function(t){return t.hasta<hasta;}).concat([{hasta:hasta,orden:orden}]);
  return {A:Object.assign({},st,{orden:oA,ordenHist:hist,sistemas:conSis(sisA)}),
    B:{orden:oB,ordenHist:[],ancla:{fecha:desde,miembroId:sig.filter(enB)[0]},navidad:st.navidad,nucleo:null,inc:st.inc,ed:{},cambios:[],bloqueos:{},coberturas:[],horizonte:st.horizonte,sistemas:sisB?[Object.assign({},sisB,{desde:'0000-01-01'})]:conSis()}};
}
export {crearMotor,normSistema,etiquetaInc,diasHabiles,finHabil,errorVacaciones,motorCon,problemasImagNuevos,problemaImagCambio,problemasNucleoNuevos,errorCambioNucleo,errorCambioImag,dividirCuadrante,equiposCiclo,repartirEquipos,porTurnoCiclo,PERMISOS};
