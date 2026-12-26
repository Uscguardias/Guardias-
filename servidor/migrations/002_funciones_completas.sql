alter table unidades add version bigint not null default 1;
alter table personas add contacto_visible boolean not null default true, add visto text, add cal_token text unique;
alter table cuadrantes add festivos jsonb not null default '["2026-12-07","2026-12-08","2026-12-25","2027-01-01","2027-01-02","2027-01-06","2027-03-01","2027-03-25","2027-03-26","2027-05-01","2027-05-27","2027-08-16","2027-10-12","2027-11-01","2027-12-06","2027-12-08","2027-12-25"]', add funciones jsonb not null default '{}';
create table avisos(id text primary key, persona_id text not null references personas on delete cascade, asunto text not null, texto text not null, creado timestamptz not null default now(), leido boolean not null default false);
create index on avisos(persona_id,creado desc); create index on registro(cuadrante_id,fecha desc);
alter table avisos enable row level security; revoke all on avisos from anon, authenticated; grant select,insert,update,delete on avisos to service_role;

-- Todo lo que necesitan las reglas, en una sola lectura coherente. Las firmas van sin imagen.
create function app_datos(p_unidad text) returns jsonb language sql stable set search_path='' as $$
 with q as (select c.id from public.cuadrantes c join public.secciones s on s.id=c.seccion_id where s.unidad_id=p_unidad)
 select jsonb_build_object('version',(select version from public.unidades where id=p_unidad),'unidad',(select jsonb_build_object('id',id,'nombre',nombre) from public.unidades where id=p_unidad),
 'secciones',(select coalesce(jsonb_agg(to_jsonb(t) order by t.id),'[]') from public.secciones t where unidad_id=p_unidad),
 'personas',(select coalesce(jsonb_agg(to_jsonb(t)-'pin_hash'-'cal_token' order by t.id),'[]') from public.personas t where unidad_id=p_unidad),
 'cuadrantes',(select coalesce(jsonb_agg(to_jsonb(t) order by t.id),'[]') from public.cuadrantes t where id in(select id from q)),
 'cuadrante_miembros',(select coalesce(jsonb_agg(to_jsonb(t) order by t.orden),'[]') from public.cuadrante_miembros t where cuadrante_id in(select id from q)),
 'orden_historico',(select coalesce(jsonb_agg(to_jsonb(t) order by t.hasta),'[]') from public.orden_historico t where cuadrante_id in(select id from q)),
 'sistemas',(select coalesce(jsonb_agg(to_jsonb(t) order by t.desde),'[]') from public.sistemas t where cuadrante_id in(select id from q)),
 'permisos',(select coalesce(jsonb_agg(to_jsonb(t) order by t.persona_id),'[]') from public.permisos t where cuadrante_id in(select id from q)),
 'incidencias',(select coalesce(jsonb_agg(to_jsonb(t) order by t.creado,t.id),'[]') from public.incidencias t where unidad_id=p_unidad),
 'ediciones',(select coalesce(jsonb_agg(to_jsonb(t) order by t.fecha),'[]') from public.ediciones t where cuadrante_id in(select id from q)),
 'cambios',(select coalesce(jsonb_agg(to_jsonb(t) order by t.creado,t.id),'[]') from public.cambios t where cuadrante_id in(select id from q)),
 'firmas',(select coalesce(jsonb_agg(jsonb_build_object('cambio_id',f.cambio_id,'rol',f.rol,'firma','x','fecha',f.fecha)),'[]') from public.firmas f join public.cambios c on c.id=f.cambio_id where c.cuadrante_id in(select id from q)),
 'coberturas',(select coalesce(jsonb_agg(to_jsonb(t) order by t.creado,t.id),'[]') from public.coberturas t where cuadrante_id in(select id from q)),
 'bloqueos',(select coalesce(jsonb_agg(to_jsonb(t) order by t.mes),'[]') from public.bloqueos t where cuadrante_id in(select id from q)),
 'sorteos',(select coalesce(jsonb_agg(to_jsonb(t) order by t.fecha),'[]') from public.sorteos t where cuadrante_id in(select id from q)),
 'actividades',(select coalesce(jsonb_agg(to_jsonb(t) order by t.fecha,t.id),'[]') from public.actividades t join public.secciones s on s.id=t.seccion_id where s.unidad_id=p_unidad),
 'actividad_personas',(select coalesce(jsonb_agg(to_jsonb(t) order by t.persona_id),'[]') from public.actividad_personas t join public.actividades a on a.id=t.actividad_id join public.secciones s on s.id=a.seccion_id where s.unidad_id=p_unidad),
 'registro',(select coalesce(jsonb_agg(to_jsonb(r)),'[]') from q cross join lateral (select * from public.registro g where g.cuadrante_id=q.id order by g.fecha desc,g.id desc limit 200) r)) $$;

-- Guarda todos los cambios de una acción a la vez, y solo si nadie ha guardado entretanto
create function app_aplicar(p_unidad text, p_version bigint, p_ops jsonb) returns jsonb language plpgsql set search_path='' as $$ declare o jsonb; v jsonb; t text; pk text[]; cols text; sets text; nv bigint; begin
 update public.unidades set version=version+1 where id=p_unidad and version=p_version returning version into nv; if nv is null then return '{"conflicto":true}'; end if;
 for o in select * from jsonb_array_elements(p_ops) loop t:=o->>'t'; v:=o->'v';
  if t='pin' then update public.personas set pin_hash=extensions.crypt(o->>'pin',extensions.gen_salt('bf',10)) where id=o->>'id' and unidad_id=p_unidad; delete from public.sesiones where persona_id=o->>'id'; delete from public.intentos where clave='pin:'||(o->>'id'); continue; end if;
  pk:=case t when 'secciones' then '{id}' when 'personas' then '{id}' when 'cuadrantes' then '{id}' when 'incidencias' then '{id}' when 'cambios' then '{id}' when 'coberturas' then '{id}' when 'actividades' then '{id}' when 'avisos' then '{id}' when 'registro' then '{}' when 'cuadrante_miembros' then '{cuadrante_id,persona_id}' when 'orden_historico' then '{cuadrante_id,hasta}' when 'sistemas' then '{cuadrante_id,desde}' when 'permisos' then '{persona_id,cuadrante_id}' when 'ediciones' then '{cuadrante_id,fecha}' when 'firmas' then '{cambio_id,rol}' when 'bloqueos' then '{cuadrante_id,mes}' when 'sorteos' then '{cuadrante_id,fecha}' when 'actividad_personas' then '{actividad_id,persona_id}' end::text[];
  if pk is null then raise exception 'tabla no permitida: %',t; end if;
  if o->>'op'='del' then if cardinality(pk)=0 then raise exception 'no se puede borrar de %',t; end if; execute format('delete from public.%I x using jsonb_populate_record(null::public.%I,$1) r where %s',t,t,(select string_agg(format('x.%I=r.%I',k,k),' and ') from unnest(pk) k)) using v; continue; end if;
  select string_agg(format('%I',k),','),string_agg(format('%I=excluded.%I',k,k),',') filter(where k<>all(pk)) into cols,sets from jsonb_object_keys(v) k;
  execute format('insert into public.%I(%s) select %s from jsonb_populate_record(null::public.%I,$1)',t,cols,cols,t)||case when cardinality(pk)=0 then '' else ' on conflict('||array_to_string(pk,',')||') do '||coalesce('update set '||sets,'nothing') end using v;
 end loop; return jsonb_build_object('version',nv); end $$;
create function app_mio(p_persona text) returns jsonb language sql stable set search_path='' as $$ select jsonb_build_object('notas',(select coalesce(jsonb_object_agg(fecha,texto),'{}') from public.notas where persona_id=p_persona),'avisos',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'asunto',asunto,'texto',texto,'creado',creado,'leido',leido) order by creado desc),'[]') from (select * from public.avisos where persona_id=p_persona order by creado desc limit 60) a)) $$;
create function app_nota(p_persona text,p_fecha date,p_texto text) returns void language plpgsql set search_path='' as $$ begin if p_texto='' then delete from public.notas where persona_id=p_persona and fecha=p_fecha; else insert into public.notas values(p_persona,p_fecha,p_texto) on conflict(persona_id,fecha) do update set texto=excluded.texto; end if; end $$;
create function app_avisos_leidos(p_persona text) returns void language sql set search_path='' as $$ update public.avisos set leido=true where persona_id=p_persona and not leido $$;
create function app_cal(p_persona text,p_nuevo boolean) returns text language sql set search_path='' as $$ update public.personas set cal_token=case when p_nuevo or cal_token is null then encode(extensions.gen_random_bytes(20),'hex') else cal_token end where id=p_persona returning cal_token $$;
create function app_cal_de(p_token text) returns jsonb language sql stable set search_path='' as $$ select jsonb_build_object('id',id,'unidad_id',unidad_id) from public.personas where cal_token=p_token and activo $$;
create function app_firmas(p_cambio text) returns jsonb language sql stable set search_path='' as $$ select coalesce(jsonb_agg(jsonb_build_object('rol',rol,'firma',firma,'fecha',fecha)),'[]') from public.firmas where cambio_id=p_cambio $$;
do $$ declare f text; begin for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'app\_%' loop execute 'revoke all on function '||f||' from public, anon, authenticated'; execute 'grant execute on function '||f||' to service_role'; end loop; end $$;
update cuadrantes set nucleo='{"desde":"2026-12-18","hasta":"2027-01-10","n":4}' where id='q1';
update personas set telefono='600 000 '||lpad((ascii(id)*7%10)::text||substr(id,2),3,'0'), email=lower(id)||'@ejemplo.invalid' where id<>'prop' and right(id,1) in('0','2','5','7');
