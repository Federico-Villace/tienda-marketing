import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const archivo = '20261201120000_videos.sql'
const sql = readFileSync(join(process.cwd(), 'supabase/migrations', archivo), 'utf8')
const sinComentarios = (s: string) => s.split('\n').filter((l) => !l.trimStart().startsWith('--')).join('\n')
const activo = sinComentarios(sql)
const plano = (s: string) => s.replace(/\s+/g, ' ')

const funcion = (nombre: string) => {
  const m = sql.match(new RegExp(`create (?:or replace )?function public\\.${nombre}\\([\\s\\S]*?\\n\\$\\$;`))
  if (!m) throw new Error(`no existe ${nombre}`)
  return m[0]
}

describe('migración videos · la tabla', () => {
  it('el timestamp es posterior a la última migración anterior (20261120120000)', () => {
    expect(Number(archivo.slice(0, 14))).toBeGreaterThan(20261120120000)
  })
  it('es aditiva: no borra ni altera nada que ya existe', () => {
    expect(activo).not.toMatch(/drop (table|column|function|type)/i)
    expect(activo).not.toMatch(/alter table public\.(generaciones|promociones|fotos)/i)
    expect(activo).not.toMatch(/create or replace function/i)
  })
  it('el estado es un enum con los cinco pasos', () => {
    expect(plano(activo)).toMatch(/create type public\.estado_video as enum \('pendiente', 'generando', 'armando', 'listo', 'fallido'\)/)
  })
  it('cada reel está atado a su promoción, su foto y UNA generación (la que cobra)', () => {
    const a = plano(activo)
    expect(a).toMatch(/promocion_id uuid not null references public\.promociones\(id\) on delete restrict/)
    expect(a).toMatch(/foto_id uuid not null references public\.fotos\(id\) on delete restrict/)
    expect(a).toMatch(/generacion_id uuid not null unique references public\.generaciones\(id\) on delete restrict/)
    expect(a).toMatch(/organizacion_id uuid not null references public\.organizaciones\(id\) on delete cascade/)
  })
  it('estilo, duración y resolución están acotados', () => {
    const a = plano(activo)
    expect(a).toMatch(/estilo text not null check \(estilo in \('giro', 'estudio', 'ruta', 'ciudad'\)\)/)
    expect(a).toMatch(/duracion_s smallint not null check \(duracion_s between 3 and 15\)/)
    expect(a).toMatch(/resolucion text not null check \(resolucion in \('720p', '1080p'\)\)/)
  })
  it('el error es corto y ninguna columna guarda un token o una clave', () => {
    expect(plano(activo)).toMatch(/error text check \(error is null or char_length\(error\) <= 500\)/)
    expect(activo).not.toMatch(/\b(token|api_key|secret|clave)\w*\s+(text|bytea)/i)
  })
  it('cada estado trae lo que le corresponde', () => {
    const a = plano(activo)
    expect(a).toMatch(/check \(estado <> 'listo' or \(video_ruta is not null and clip_ruta is not null\)\)/)
    expect(a).toMatch(/check \(estado not in \('generando', 'armando'\) or iniciado_en is not null\)/)
    expect(a).toMatch(/check \(not aprobado or \(estado = 'listo' and aprobado_por is not null\)\)/)
    expect(a).toMatch(/check \(\(cierre_ruta is null\) = \(cierre_hash is null\)\)/)
  })
  it('un solo reel aprobado por promoción (índice parcial único)', () => {
    expect(plano(activo)).toMatch(/create unique index videos_un_aprobado on public\.videos \(promocion_id\) where aprobado/)
  })
})

describe('migración videos · quién lee y quién escribe (regla #5)', () => {
  it('RLS activa con solo lectura por pertenencia y ninguna política de escritura', () => {
    const a = plano(activo)
    expect(a).toMatch(/alter table public\.videos enable row level security/)
    expect(a).toMatch(/create policy "lectura por pertenencia" on public\.videos for select using \(public\.es_miembro\(organizacion_id\)\)/)
    expect(a).not.toMatch(/on public\.videos for (insert|update|delete|all)/i)
  })
  it('el bucket videos es privado y sin policies', () => {
    const a = plano(activo)
    expect(a).toMatch(/insert into storage\.buckets \(id, name, public\) values \('videos', 'videos', false\) on conflict \(id\) do nothing/)
    expect(a).not.toMatch(/on storage\.objects/i)
  })
  it('las dos funciones son solo de service_role', () => {
    const a = plano(activo)
    for (const f of ['vencer_videos(uuid, integer)', 'aprobar_video(uuid, uuid)']) {
      const esc = f.replace(/[()]/g, '\\$&')
      expect(a).toMatch(new RegExp(`revoke all on function public\\.${esc} from public, anon, authenticated`))
      expect(a).toMatch(new RegExp(`grant execute on function public\\.${esc} to service_role`))
    }
  })
})

describe('migración videos · vencer_videos', () => {
  const f = plano(funcion('vencer_videos'))
  it('rechaza minutos inválidos', () => {
    expect(f).toMatch(/p_minutos is null or p_minutos < 1/)
    expect(f).toMatch(/errcode = '22023'/)
  })
  it('solo vence los que están generando o armando, de esa organización y pasados del límite', () => {
    expect(f).toMatch(/organizacion_id = p_org and estado in \('generando', 'armando'\) and iniciado_en < now\(\) - make_interval\(mins => p_minutos\)/)
  })
  it('los pasa a fallido con un error claro', () => {
    expect(f).toMatch(/set estado = 'fallido', error = 'Se cortó a mitad'/)
  })
  it('si la generación seguía abierta la cierra con el costo estimado (pudo cobrarse); la que ya está ok no se toca', () => {
    expect(f).toMatch(/set estado = 'error', costo_real_usd = g\.costo_estimado_usd/)
    expect(f).toMatch(/g\.estado in \('confirmada', 'corriendo'\)/)
  })
  it('devuelve cuántos venció', () => {
    expect(f).toMatch(/returns integer/)
    expect(f).toMatch(/return coalesce\(array_length\(v_ids, 1\), 0\)/)
  })
})

describe('migración videos · aprobar_video', () => {
  const f = plano(funcion('aprobar_video'))
  it('un reel que no existe es 404 y uno que no está listo es 409', () => {
    expect(f).toMatch(/errcode = 'PT404'/)
    expect(f).toMatch(/if v\.estado <> 'listo' then raise exception 'El reel todavía no está listo' using errcode = 'PT409'/)
  })
  it('serializa por promoción, libera al anterior y aprueba este', () => {
    expect(f).toMatch(/from public\.promociones where id = v\.promocion_id for update/)
    const libera = f.indexOf('set aprobado = false')
    const aprueba = f.indexOf('set aprobado = true')
    expect(libera).toBeGreaterThan(-1)
    expect(aprueba).toBeGreaterThan(libera)
    expect(f).toMatch(/aprobado_por = p_usuario/)
  })
})

describe('migración videos · bajada', () => {
  it('trae la bajada comentada', () => {
    expect(sql).toMatch(/-- BAJADA/)
    expect(sql).toMatch(/-- drop table public\.videos;/)
  })
})
