-- Reels (ADR-043): la IA mueve la moto y la placa aprobada cierra el video.
--
-- ADITIVA: un tipo, una tabla, un bucket y dos funciones nuevas. No toca ninguna tabla ni función que ya existe.
-- · `videos` es UNA fila por reel. La plata no vive acá: el cobro es una fila de `generaciones` (tipo = 'video'), así el
--   mismo `confirmar_generacion` (doble click, vencimiento, tope mensual) y el mismo `gasto_generaciones_mes` valen para
--   el video sin cambiar una línea. La generación de video va con foto_id y promocion_id NULL (esos checks son de imágenes):
--   la foto y la promoción viven acá.
-- · Nada de esto lo escribe un cliente (regla #5): la tabla solo tiene lectura y las funciones solo las ejecuta service_role.
-- · `interaccion_id` es un id público de Google, no un secreto. Ninguna columna guarda tokens ni claves (regla #4).
-- · El bucket `videos` es privado y sin policies: ni los usuarios ni la clave publicable lo leen; el servidor sí.

-- ═══════════════════════════════════════════════════════════════
-- videos
-- ═══════════════════════════════════════════════════════════════

create type public.estado_video as enum ('pendiente', 'generando', 'armando', 'listo', 'fallido');

create table public.videos (
  id                uuid primary key default gen_random_uuid(),
  organizacion_id   uuid not null references public.organizaciones(id) on delete cascade,
  promocion_id      uuid not null references public.promociones(id) on delete restrict,
  -- Qué versión aprobada de la promoción dio la placa de cierre.
  aprobacion_version integer not null check (aprobacion_version >= 1),
  generacion_id     uuid not null unique references public.generaciones(id) on delete restrict,
  foto_id           uuid not null references public.fotos(id) on delete restrict,
  estilo            text not null check (estilo in ('giro', 'estudio', 'ruta', 'ciudad')),
  duracion_s        smallint not null check (duracion_s between 3 and 15),
  resolucion        text not null check (resolucion in ('720p', '1080p')),
  estado            public.estado_video not null default 'pendiente',
  -- Id de la interacción en Google (si lo devolvió). No es un secreto.
  interaccion_id    text check (interaccion_id is null or char_length(interaccion_id) <= 200),
  clip_ruta         text,
  cierre_ruta       text,
  cierre_hash       text,
  video_ruta        text,
  error             text check (error is null or char_length(error) <= 500),
  aprobado          boolean not null default false,
  aprobado_por      uuid references auth.users(id) on delete set null,
  aprobado_en       timestamptz,
  creado_por        uuid references auth.users(id) on delete set null,
  creado_en         timestamptz not null default now(),
  iniciado_en       timestamptz,
  terminado_en      timestamptz,
  actualizado_en    timestamptz not null default now(),
  -- Cada estado trae lo que le corresponde.
  check (estado <> 'listo' or (video_ruta is not null and clip_ruta is not null)),
  check (estado not in ('generando', 'armando') or iniciado_en is not null),
  check (not aprobado or (estado = 'listo' and aprobado_por is not null)),
  check ((cierre_ruta is null) = (cierre_hash is null))
);

create index videos_org on public.videos (organizacion_id, creado_en desc);
create index videos_promocion on public.videos (promocion_id, creado_en desc);
create index videos_foto on public.videos (foto_id);
-- Un solo reel aprobado por promoción.
create unique index videos_un_aprobado on public.videos (promocion_id) where aprobado;

alter table public.videos enable row level security;
create policy "lectura por pertenencia" on public.videos
  for select using (public.es_miembro(organizacion_id));
-- Sin políticas de escritura: escribe solo el backend con la sb_secret (regla #5).

-- ═══════════════════════════════════════════════════════════════
-- Bucket privado de videos: clip.mp4, cierre.png y reel.mp4 de cada reel
-- ═══════════════════════════════════════════════════════════════

insert into storage.buckets (id, name, public)
values ('videos', 'videos', false)
on conflict (id) do nothing;

-- ═══════════════════════════════════════════════════════════════
-- vencer_videos: los reels que se cortaron a mitad pasan a 'fallido'
-- ═══════════════════════════════════════════════════════════════
-- Sin cron (el plan Hobby solo permite uno por día): lo llama la lectura del estado. Si la generación seguía abierta
-- (confirmada o corriendo) pudo haberse cobrado, así que se cierra con el costo ESTIMADO como real: misma regla que el
-- timeout de Gemini. Si el clip ya se guardó, la generación está 'ok' y no se toca.

create function public.vencer_videos(p_org uuid, p_minutos integer)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  if p_minutos is null or p_minutos < 1 then
    raise exception 'Los minutos no son válidos' using errcode = '22023';
  end if;

  with vencidos as (
    update public.videos
       set estado = 'fallido',
           error = 'Se cortó a mitad',
           terminado_en = now(),
           actualizado_en = now()
     where organizacion_id = p_org
       and estado in ('generando', 'armando')
       and iniciado_en < now() - make_interval(mins => p_minutos)
    returning id, generacion_id
  )
  select coalesce(array_agg(id), '{}') into v_ids from vencidos;

  update public.generaciones g
     set estado = 'error',
         costo_real_usd = g.costo_estimado_usd,
         error = 'Se cortó a mitad',
         terminada_en = now()
   where g.id in (select generacion_id from public.videos where id = any(v_ids))
     and g.estado in ('confirmada', 'corriendo');

  return coalesce(array_length(v_ids, 1), 0);
end;
$$;

-- ═══════════════════════════════════════════════════════════════
-- aprobar_video: uno solo por promoción
-- ═══════════════════════════════════════════════════════════════

create function public.aprobar_video(p_id uuid, p_usuario uuid)
returns public.videos
language plpgsql
set search_path = ''
as $$
declare
  v public.videos;
begin
  select * into v from public.videos where id = p_id;
  if not found then
    raise exception 'El reel no existe' using errcode = 'PT404';
  end if;

  -- Serializa las aprobaciones de la misma promoción.
  perform 1 from public.promociones where id = v.promocion_id for update;
  select * into v from public.videos where id = p_id for update;

  if v.estado <> 'listo' then
    raise exception 'El reel todavía no está listo' using errcode = 'PT409';
  end if;

  -- Primero se libera al anterior: el índice parcial admite uno solo.
  update public.videos
     set aprobado = false, aprobado_por = null, aprobado_en = null, actualizado_en = now()
   where promocion_id = v.promocion_id and aprobado and id <> p_id;

  update public.videos
     set aprobado = true, aprobado_por = p_usuario, aprobado_en = now(), actualizado_en = now()
   where id = p_id
  returning * into v;

  return v;
end;
$$;

revoke all on function public.vencer_videos(uuid, integer) from public, anon, authenticated;
grant execute on function public.vencer_videos(uuid, integer) to service_role;
revoke all on function public.aprobar_video(uuid, uuid) from public, anon, authenticated;
grant execute on function public.aprobar_video(uuid, uuid) to service_role;

-- BAJADA (manual, solo si hay que deshacer. El bucket debe estar vacío antes):
-- drop function public.aprobar_video(uuid, uuid);
-- drop function public.vencer_videos(uuid, integer);
-- delete from storage.buckets where id = 'videos';
-- drop table public.videos;
-- drop type public.estado_video;
