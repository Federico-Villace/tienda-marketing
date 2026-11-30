import { describe, it, expect, vi } from 'vitest'
import { HEADER_USUARIO } from '../auth/acceso'
import { ORGANIZACION_PILOTO_ID } from '../organizacion'
import { filaPromocion, ID_FOTO, ID_PROMO } from '../promocion/fixture'
import { manejarArmarDeNuevo } from './armar-de-nuevo'

const VIDEO_ID = '99999999-9999-4999-8999-999999999999'
const entorno = { NEXT_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_xyz' }
const HASH = 'a'.repeat(64)
const video = (o: Record<string, unknown> = {}) => ({
  id: VIDEO_ID, organizacion_id: ORGANIZACION_PILOTO_ID, promocion_id: ID_PROMO, aprobacion_version: 1, generacion_id: 'g1', foto_id: ID_FOTO, estilo: 'giro',
  duracion_s: 8, resolucion: '720p', estado: 'fallido', interaccion_id: null, clip_ruta: `${ORGANIZACION_PILOTO_ID}/${VIDEO_ID}/clip.mp4`,
  cierre_ruta: `${ORGANIZACION_PILOTO_ID}/${VIDEO_ID}/cierre.png`, cierre_hash: HASH, video_ruta: null, error: 'x', aprobado: false,
  iniciado_en: '2026-12-01T10:00:00Z', terminado_en: null, creado_en: '2026-12-01T10:00:00Z', ...o,
})
const aprobada = (o: Record<string, unknown> = {}) => filaPromocion({ id: ID_PROMO, estado: 'aprobada', aspecto: '9:16', placa_ruta: 'o/placa.png', ...o } as never)

type Mundo = { rol?: string | null; video?: unknown; promo?: unknown; transicionVacia?: boolean; clipFalta?: boolean }
function mundo(o: Mundo = {}) {
  const log: string[] = []
  const parches: any[] = []
  const f = vi.fn<typeof fetch>(async (u, init) => {
    const url = new URL(String(u))
    const p = url.pathname
    const metodo = init?.method ?? 'GET'
    if (p === '/rest/v1/miembros') return Response.json(o.rol === null ? [] : [{ rol: o.rol ?? 'operador' }])
    if (p === '/rest/v1/videos' && metodo === 'GET') return Response.json(o.video === null ? [] : [o.video ?? video()])
    if (p === '/rest/v1/promociones') return Response.json(o.promo === null ? [] : [o.promo ?? aprobada()])
    if (p === '/rest/v1/aprobaciones_promocion') return Response.json([{ version: 2 }])
    if (p === '/rest/v1/videos' && metodo === 'PATCH') {
      const cuerpo = JSON.parse(String(init!.body))
      parches.push({ filtros: Object.fromEntries(url.searchParams.entries()), cuerpo })
      log.push(`videos:${cuerpo.estado}`)
      return Response.json(o.transicionVacia && cuerpo.estado === 'armando' ? [] : [{ id: VIDEO_ID }])
    }
    if (p.startsWith('/storage/v1/object/authenticated/videos/')) { log.push('descarga:clip'); return o.clipFalta ? new Response('{"message":"x"}', { status: 404 }) : new Response(new Uint8Array([1, 2, 3])) }
    if (p.startsWith('/storage/v1/object/videos/')) { log.push(`subida:${p.split('/').pop()}`); return new Response('{}', { status: 200 }) }
    throw new Error(`URL inesperada: ${metodo} ${url}`)
  })
  return { f, log, parches }
}
const cierreNuevo = (hash = 'b'.repeat(64)) => vi.fn(async () => ({ png: new Uint8Array([5]), hash }))
const pedir = (m: ReturnType<typeof mundo>, o: { id?: string; usuario?: string | null; armarCierre?: any; armarReel?: any } = {}) =>
  manejarArmarDeNuevo(
    new Request('https://app.ejemplo.com/x', { method: 'POST', headers: o.usuario === null ? {} : { [HEADER_USUARIO]: 'u-1' } }),
    o.id ?? VIDEO_ID,
    entorno,
    m.f,
    { armarCierre: o.armarCierre ?? cierreNuevo(), armarReel: o.armarReel ?? vi.fn(async () => new Uint8Array([9])), ahora: () => 5000 },
  )

describe('armar de nuevo (gratis)', () => {
  it('un reel fallido con clip: descarga el clip, rearma la placa, arma y queda listo con la versión aprobada actual', async () => {
    const m = mundo()
    const r = await pedir(m)
    expect(r.status).toBe(200)
    expect(await r.json()).toMatchObject({ estado: 'listo' })
    expect(m.log).toEqual(['videos:armando', 'descarga:clip', expect.stringMatching(/^subida:cierre-bbbbbbbbbbbb\.png$/), expect.stringMatching(/^subida:reel-/), 'videos:listo'])
    expect(m.parches[0].filtros.estado).toBe('eq.fallido')
    expect(m.parches[0].cuerpo).toMatchObject({ estado: 'armando', aprobado: false, aprobado_por: null, error: null })
    expect(m.parches[0].cuerpo.iniciado_en).toBeTruthy()
    expect(m.parches[1].filtros.estado).toBe('eq.armando')
    expect(m.parches[1].cuerpo).toMatchObject({ estado: 'listo', cierre_hash: 'b'.repeat(64), aprobacion_version: 2 })
  })

  it('si la placa no cambió no vuelve a subir el cierre', async () => {
    const m = mundo()
    await pedir(m, { armarCierre: cierreNuevo(HASH) })
    expect(m.log.some((x) => x.startsWith('subida:cierre'))).toBe(false)
  })

  it('un reel LISTO también se puede rearmar (por ejemplo si se volvió a aprobar la promoción), y pierde la aprobación', async () => {
    const m = mundo({ video: video({ estado: 'listo', video_ruta: 'o/r.mp4', aprobado: true }) })
    expect((await pedir(m)).status).toBe(200)
    expect(m.parches[0].filtros.estado).toBe('eq.listo')
    expect(m.parches[0].cuerpo).toMatchObject({ aprobado: false })
  })

  it.each(['pendiente', 'generando', 'armando'])('un reel %s no se rearma (409)', async (estado) => {
    const m = mundo({ video: video({ estado }) })
    expect((await pedir(m)).status).toBe(409)
    expect(m.parches).toHaveLength(0)
  })

  it('sin clip guardado es 422: hay que hacer un reel nuevo', async () => {
    const m = mundo({ video: video({ clip_ruta: null }) })
    expect((await pedir(m)).status).toBe(422)
    expect(m.parches).toHaveLength(0)
  })

  it('si la promoción ya no está aprobada es 409', async () => {
    const m = mundo({ promo: aprobada({ estado: 'borrador' } as never) })
    expect((await pedir(m)).status).toBe(409)
    expect(m.parches).toHaveLength(0)
  })

  it('si otro proceso ya lo estaba armando (la transición no se aplica) es 409 y no arma', async () => {
    const armar = vi.fn(async () => new Uint8Array([9]))
    const m = mundo({ transicionVacia: true })
    expect((await pedir(m, { armarReel: armar })).status).toBe(409)
    expect(armar).not.toHaveBeenCalled()
  })

  it('si ffmpeg falla el reel queda fallido con el clip a salvo', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const m = mundo()
    const r = await pedir(m, { armarReel: vi.fn(async () => { throw new Error('ffmpeg') }) })
    expect(r.status).toBe(500)
    expect(m.parches.at(-1).cuerpo).toMatchObject({ estado: 'fallido' })
    spy.mockRestore()
  })

  it('si el clip ya no está en Storage el reel queda fallido (no se queda armando para siempre)', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const m = mundo({ clipFalta: true })
    expect((await pedir(m)).status).toBe(500)
    expect(m.parches.at(-1).cuerpo).toMatchObject({ estado: 'fallido' })
    spy.mockRestore()
  })

  it('un lector no puede (403), sin sesión 401, ajeno o inválido 404', async () => {
    expect((await pedir(mundo({ rol: 'lector' }))).status).toBe(403)
    expect((await pedir(mundo(), { usuario: null })).status).toBe(401)
    expect((await pedir(mundo(), { id: 'x' })).status).toBe(404)
    expect((await pedir(mundo({ video: null }))).status).toBe(404)
  })
})
