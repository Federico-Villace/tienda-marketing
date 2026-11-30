import { describe, it, expect, vi } from 'vitest'
import { MARCAS } from '../datos/marcas'
import { ORGANIZACION_PILOTO_ID } from '../organizacion'
import { filaPromocion, ID_FOTO, ID_PROMO } from '../promocion/fixture'
import { leerReels, manejarListaVideos } from './lista'

const s = { url: 'https://abc.supabase.co', secretKey: 'sb_secret_xyz' }
const promo = (o: Record<string, unknown> = {}) =>
  filaPromocion({ id: ID_PROMO, estado: 'aprobada', marca_id: MARCAS[3]!.id, foto_id: ID_FOTO, placa_ruta: 'o/placa.png', ...o } as never)
const video = (o: Record<string, unknown> = {}) => ({
  id: 'v1', promocion_id: ID_PROMO, estado: 'listo', estilo: 'giro', duracion_s: 8, error: null, aprobado: false, creado_en: '2026-12-01T10:00:00Z',
  clip_ruta: 'o/v1/clip.mp4', video_ruta: 'o/v1/reel.mp4', cierre_ruta: 'o/v1/cierre.png', iniciado_en: '2026-12-01T10:00:10Z', terminado_en: '2026-12-01T10:02:00Z',
  generaciones: { costo_real_usd: 0.55, costo_estimado_usd: 0.69, estado: 'ok' }, ...o,
})

function mundo(o: { promos?: unknown[]; videos?: unknown[]; gasto?: number } = {}) {
  const consultas: URL[] = []
  const f = vi.fn<typeof fetch>(async (u, init) => {
    const url = new URL(String(u))
    consultas.push(url)
    const p = url.pathname
    if (p === '/rest/v1/promociones') return Response.json(o.promos ?? [promo()])
    if (p === '/rest/v1/videos') return Response.json(o.videos ?? [])
    if (p === '/rest/v1/rpc/gasto_generaciones_mes') return Response.json(o.gasto ?? 2)
    if (p.startsWith('/storage/v1/object/sign/')) {
      const bucket = p.split('/').pop()!
      const { paths } = JSON.parse(String(init!.body))
      return Response.json(paths.map((x: string) => ({ path: x, signedURL: `/object/sign/${bucket}/${x}?token=T`, error: null })))
    }
    throw new Error(`URL inesperada: ${url}`)
  })
  return { f, consultas }
}

describe('leerReels', () => {
  it('lista solo promociones APROBADAS de la organización', async () => {
    const m = mundo()
    await leerReels(s, m.f)
    const q = m.consultas.find((u) => u.pathname === '/rest/v1/promociones')!
    expect(q.searchParams.get('estado')).toBe('eq.aprobada')
    expect(q.searchParams.get('organizacion_id')).toBe(`eq.${ORGANIZACION_PILOTO_ID}`)
  })

  it('arma la tarjeta: marca, modelo, precio formateado y miniatura firmada de la placa', async () => {
    const r = await leerReels(s, mundo().f)
    expect(r.promociones[0]).toMatchObject({ id: ID_PROMO, marca: MARCAS[3]!.nombre, modelo: 'TRK 502', precio: '$ 4.500.000', disponible: true, motivo: null })
    expect(r.promociones[0]!.miniaturaUrl).toBe('https://abc.supabase.co/storage/v1/object/sign/creativos/o/placa.png?token=T')
  })

  it('una placa de varias motos aparece pero no disponible, con el motivo', async () => {
    const m = mundo({ promos: [promo({ motos_extra: [{ fotoId: ID_FOTO, modelo: 'X', precio: { moneda: 'ARS', monto: 1 }, promo: { tipo: 'ninguna', detalle: '' } }] } as never)] })
    const r = await leerReels(s, m.f)
    expect(r.promociones[0]).toMatchObject({ disponible: false })
    expect(r.promociones[0]!.motivo).toMatch(/una sola moto/i)
  })

  it('no trae los reels pendientes (estimados sin confirmar) y firma el video y el cierre de los listos', async () => {
    const m = mundo({ videos: [video()] })
    const r = await leerReels(s, m.f)
    const q = m.consultas.find((u) => u.pathname === '/rest/v1/videos')!
    expect(q.searchParams.get('estado')).toBe('neq.pendiente')
    const v = r.promociones[0]!.reels[0]!
    expect(v).toMatchObject({ id: 'v1', estado: 'listo', estilo: 'giro', duracionS: 8, costoUsd: 0.55, aprobado: false, puedeArmarDeNuevo: false })
    expect(v.videoUrl).toBe('https://abc.supabase.co/storage/v1/object/sign/videos/o/v1/reel.mp4?token=T')
    expect(v.descargaUrl).toContain('download=')
  })

  it('un reel en curso no tiene URL; uno fallido con clip guardado se puede armar de nuevo gratis', async () => {
    const m = mundo({
      videos: [
        video({ id: 'v2', estado: 'generando', video_ruta: null, clip_ruta: null, generaciones: { costo_real_usd: null, costo_estimado_usd: 0.69, estado: 'corriendo' } }),
        video({ id: 'v3', estado: 'fallido', video_ruta: null, error: 'x', generaciones: { costo_real_usd: 0.55, costo_estimado_usd: 0.69, estado: 'ok' } }),
        video({ id: 'v4', estado: 'fallido', video_ruta: null, clip_ruta: null, error: 'y', generaciones: { costo_real_usd: 0, costo_estimado_usd: 0.69, estado: 'error' } }),
      ],
    })
    const r = (await leerReels(s, m.f)).promociones[0]!.reels
    expect(r.map((x) => [x.id, x.videoUrl, x.puedeArmarDeNuevo])).toEqual([['v2', null, false], ['v3', null, true], ['v4', null, false]])
    // En curso: el costo que se muestra es el estimado (todavía no hay real).
    expect(r[0]!.costoUsd).toBe(0.69)
  })

  it('devuelve lo que queda del mes si hay tope', async () => {
    const r = await leerReels(s, mundo({ gasto: 2 }).f, { topeUsd: 10 })
    expect(r).toMatchObject({ gastadoUsd: 2, topeUsd: 10, restanteUsd: 8 })
  })

  it('sin promociones aprobadas no consulta videos', async () => {
    const m = mundo({ promos: [] })
    const r = await leerReels(s, m.f)
    expect(r.promociones).toEqual([])
    expect(m.consultas.some((u) => u.pathname === '/rest/v1/videos')).toBe(false)
  })
})

describe('GET /api/videos (manejarListaVideos)', () => {
  const entorno = { NEXT_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_xyz', PRESUPUESTO_MENSUAL_USD: '10' }
  const pedido = (usuario: string | null = 'u-1') => new Request('https://app.ejemplo.com/api/videos', { headers: usuario ? { 'x-usuario-id': usuario } : {} })
  const conMiembros = (rol: string | null, base: ReturnType<typeof mundo>) =>
    vi.fn<typeof fetch>(async (u, init) => (new URL(String(u)).pathname === '/rest/v1/miembros' ? Response.json(rol ? [{ rol }] : []) : base.f(u, init)))

  it('sin sesión 401, sin membresía 403', async () => {
    expect((await manejarListaVideos(pedido(null), entorno, mundo().f)).status).toBe(401)
    expect((await manejarListaVideos(pedido(), entorno, conMiembros(null, mundo()))).status).toBe(403)
  })

  it('un lector PUEDE mirar los reels (solo lectura)', async () => {
    const r = await manejarListaVideos(pedido(), entorno, conMiembros('lector', mundo()))
    expect(r.status).toBe(200)
    const c = await r.json()
    expect(c.promociones).toHaveLength(1)
    expect(c).toMatchObject({ topeUsd: 10, gastadoUsd: 2, restanteUsd: 8 })
  })
})
