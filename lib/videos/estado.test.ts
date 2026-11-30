import { describe, it, expect, vi } from 'vitest'
import { HEADER_USUARIO } from '../auth/acceso'
import { ORGANIZACION_PILOTO_ID } from '../organizacion'
import { manejarEstadoVideo } from './estado'

const VIDEO_ID = '99999999-9999-4999-8999-999999999999'
const entorno = { NEXT_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_xyz' }
const fila = (o: Record<string, unknown> = {}) => ({
  id: VIDEO_ID, estado: 'generando', estilo: 'giro', duracion_s: 8, error: null, aprobado: false, creado_en: '2026-12-01T10:00:00Z', iniciado_en: '2026-12-01T10:00:05Z',
  clip_ruta: null, video_ruta: null, generaciones: { costo_real_usd: null, costo_estimado_usd: 0.69, estado: 'corriendo' }, promociones: { modelo: 'TRK 502' }, ...o,
})

function mundo(o: { rol?: string | null; video?: unknown; vencerFalla?: boolean } = {}) {
  const log: string[] = []
  const consultas: URL[] = []
  const f = vi.fn<typeof fetch>(async (u, init) => {
    const url = new URL(String(u))
    consultas.push(url)
    const p = url.pathname
    if (p === '/rest/v1/miembros') return Response.json(o.rol === null ? [] : [{ rol: o.rol ?? 'lector' }])
    if (p === '/rest/v1/rpc/vencer_videos') {
      log.push(`vencer:${init!.body}`)
      return o.vencerFalla ? new Response('{"message":"x"}', { status: 500 }) : Response.json(0)
    }
    if (p === '/rest/v1/videos') { log.push('leer'); return Response.json(o.video === null ? [] : [o.video ?? fila()]) }
    if (p.startsWith('/storage/v1/object/sign/videos')) {
      const { paths } = JSON.parse(String(init!.body))
      return Response.json(paths.map((x: string) => ({ path: x, signedURL: `/object/sign/videos/${x}?token=T`, error: null })))
    }
    throw new Error(`URL inesperada: ${url}`)
  })
  return { f, log, consultas }
}
const pedir = (m: ReturnType<typeof mundo>, id = VIDEO_ID, usuario: string | null = 'u-1') =>
  manejarEstadoVideo(new Request('https://app.ejemplo.com/x', { headers: usuario ? { [HEADER_USUARIO]: usuario } : {} }), id, entorno, m.f)

describe('GET /api/videos/[id] (estado)', () => {
  it('antes de leer, vence los reels cortados de la organización (sin cron: el plan solo permite uno por día)', async () => {
    const m = mundo()
    await pedir(m)
    expect(m.log[0]).toBe(`vencer:${JSON.stringify({ p_org: ORGANIZACION_PILOTO_ID, p_minutos: 6 })}`)
    expect(m.log[1]).toBe('leer')
  })

  it('si vencer falla igual responde el estado', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const r = await pedir(mundo({ vencerFalla: true }))
    expect(r.status).toBe(200)
    spy.mockRestore()
  })

  it('en curso: estado, costo estimado y sin URL; lo puede mirar un lector', async () => {
    const r = await pedir(mundo({ rol: 'lector' }))
    expect(r.status).toBe(200)
    expect(await r.json()).toMatchObject({ id: VIDEO_ID, estado: 'generando', duracionS: 8, costoUsd: 0.69, videoUrl: null, descargaUrl: null, puedeArmarDeNuevo: false })
  })

  it('listo: devuelve la URL firmada del video y la de descarga', async () => {
    const m = mundo({ video: fila({ estado: 'listo', video_ruta: 'o/v/reel.mp4', clip_ruta: 'o/v/clip.mp4', generaciones: { costo_real_usd: 0.55, costo_estimado_usd: 0.69, estado: 'ok' } }) })
    const c = await (await pedir(m)).json()
    expect(c.videoUrl).toBe('https://abc.supabase.co/storage/v1/object/sign/videos/o/v/reel.mp4?token=T')
    expect(c.descargaUrl).toContain('&download=reel-trk-502.mp4')
    expect(c.costoUsd).toBe(0.55)
  })

  it('fallido con el clip guardado se puede armar de nuevo; el mensaje de error llega', async () => {
    const c = await (await pedir(mundo({ video: fila({ estado: 'fallido', error: 'No se pudo armar', clip_ruta: 'o/v/clip.mp4' }) }))).json()
    expect(c).toMatchObject({ estado: 'fallido', error: 'No se pudo armar', puedeArmarDeNuevo: true })
  })

  it('sin sesión 401, sin membresía 403, id inválido o ajeno 404; la ruta de Storage nunca se devuelve', async () => {
    expect((await pedir(mundo(), VIDEO_ID, null)).status).toBe(401)
    expect((await pedir(mundo({ rol: null }))).status).toBe(403)
    expect((await pedir(mundo(), 'x')).status).toBe(404)
    expect((await pedir(mundo({ video: null }))).status).toBe(404)
    const cuerpo = JSON.stringify(await (await pedir(mundo({ video: fila({ clip_ruta: 'secreto/ruta.mp4' }) }))).json())
    expect(cuerpo).not.toContain('secreto/ruta')
  })

  it('lee solo de su organización', async () => {
    const m = mundo()
    await pedir(m)
    const q = m.consultas.find((u) => u.pathname === '/rest/v1/videos')!
    expect(q.searchParams.get('organizacion_id')).toBe(`eq.${ORGANIZACION_PILOTO_ID}`)
    expect(q.searchParams.get('id')).toBe(`eq.${VIDEO_ID}`)
  })
})
