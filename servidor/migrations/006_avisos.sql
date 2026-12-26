-- Avisos: marcar como leído y borrar, uno o todos hasta el que se está viendo. Cada persona solo toca los suyos.
create function app_aviso(p_persona text,p_que text,p_id text,p_todos boolean) returns jsonb language plpgsql set search_path='' as $$
declare h timestamptz; begin
 select creado into h from public.avisos where id=p_id and persona_id=p_persona;
 if h is not null then
  if p_que='leer' then update public.avisos set leido=true where persona_id=p_persona and not leido and (id=p_id or (p_todos and creado<=h));
  elsif p_que='borrar' then delete from public.avisos where persona_id=p_persona and (id=p_id or (p_todos and creado<=h));
  else raise exception 'acción no válida'; end if;
 end if;
 return public.app_mio(p_persona)->'avisos'; end $$;
revoke all on function app_aviso(text,text,text,boolean) from public, anon, authenticated; grant execute on function app_aviso(text,text,text,boolean) to service_role;
