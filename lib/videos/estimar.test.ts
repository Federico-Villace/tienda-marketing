import { describe, it, expect, vi } from 'vitest'
import { HEADER_USUARIO } from '../auth/acceso'
import { ORGANIZACION_PILOTO_ID } from '../organizacion'
import { filaPromocion, ID_FOTO, ID_PROMO } from '../promocion/fixture'
import { manejarEstimacionVideo } from './estimar'
import { estimarVideo } from './precios'
import { promptVideo } from './prompt'

const CLAVE = 'AIza-SECRETISIMA-1234'
const entorno = { NEXT_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_xyz', GEMINI_API_KEY: CLAVE, PRESUPUESTO_MENSUAL_USD: '10' }
const VIDEO_ID = '99999999-9999-4999-8999-999999999999'
const GEN_ID = '88888888-8888-4888-8888-888888888888'
const ahora = () => Date.parse('2026-12-01T12:00:00Z')

type Mundo = { rol?: string | null; promo?: Record<string, unknown> | null; foto?: Record<string, unknown> | null; aprobaciones?: unknown[]; gastado?: number }

function mundo(o: Mundo = {}) {
  const insertados: { tabla: string; fila: any }[] = []
  const subidas: { bucket: string; ruta: string }[] = []
  const hosts: string[] = []
  const f = vi.fn<typeof fetch>(async (u, init) => {
    const url = new URL(String(u))
    hosts.push(url.hostname)
    const metodo = init?.method ?? 'GET'
    const p = url.pathname
    if (p === '/rest/v1/miembros') return Response.json(o.rol === null ? [] : [{ rol: o.rol ?? 'director' }])
    if (p === '/rest/v1/promociones') return Response.json(o.promo === null ? [] : [o.promo ?? aprobada()])
    if (p === '/rest/v1/fotos') return Response.json(o.foto === null ? [] : [o.foto ?? { ruta: 'o/f.jpg', borrada_en: null }])
    if (p === '/rest/v1/aprobaciones_promocion') return Response.json(o.aprobaciones ?? [{ version: 3 }])
    if (p === '/rest/v1/rpc/gasto_generaciones_mes') return Response.json(o.gastado ?? 1)
    if (p === '/rest/v1/generaciones' && metodo === 'POST') {
      const fila = JSON.parse(String(init!.body))
      insertados.push({ tabla: 'generaciones', fila })
      return Response.json([{ id: GEN_ID, ...fila }])
    }
    if (p === '/rest/v1/videos' && metodo === 'POST') {
      const fila = JSON.parse(String(init!.body))
      insertados.push({ tabla: 'videos', fila })
      return Response.json([fila])
    }
    if (p.startsWith('/storage/v1/object/sign/videos')) {
      const { paths } = JSON.parse(String(init!.body))
      return Response.json(paths.map((x: string) => ({ path: x, signedURL: `/object/sign/videos/${x}?token=T`, error: null })))
    }
    if (p.startsWith('/storage/v1/object/videos/')) {
      subidas.push({ bucket: 'videos', ruta: p.replace('/storage/v1/object/videos/', '') })
      return new Response('{}', { status: 200 })
    }
    throw new Error(`URL inesperada: ${metodo} ${url}`)
  })
  return { f, insertados, subidas, hosts }
}
const aprobada = (o: Record<string, unknown> = {}) => filaPromocion({ id: ID_PROMO, estado: 'aprobada', foto_id: ID_FOTO, aspecto: '9:16', placa_ruta: 'o/placa.png', placa_hash: 'h', ...o } as never)

const armarCierre = vi.fn(async () => ({ png: new Uint8Array([1, 2, 3]), hash: 'abc'.padEnd(64, '0') }))
const pedido = (cuerpo: unknown = { promocionId: ID_PROMO, estilo: 'giro', duracionS: 8 }, usuario: string | null = 'u-1') =>
  new Request('https://app.ejemplo.com/api/videos', { method: 'POST', headers: { 'content-type': 'application/json', ...(usuario ? { [HEADER_USUARIO]: usuario } : {}) }, body: JSON.stringify(cuerpo) })
const estimar = (m: ReturnType<typeof mundo>, cuerpo?: unknown, e: Record<string, string | undefined> = entorno, usuario: string | null = 'u-1') =>
  manejarEstimacionVideo(pedido(cuerpo, usuario), e, m.f, { armarCierre, ahora, nuevoId: () => VIDEO_ID })

describe('estimar un reel: nunca gasta ni llama a Gemini', () => {
  it('201 con el estimado del servidor, el restante del mes y el cierre firmado', async () => {
    const m = mundo({ gastado: 1 })
    const r = await estimar(m)
    expect(r.status).toBe(201)
    const c = await r.json()
    expect(c).toMatchObject({ videoId: VIDEO_ID, estimadoUsd: estimarVideo('gemini-omni-1.2-flash', 8), duracionS: 8, topeUsd: 10, gastadoUsd: 1, restanteUsd: 9, excedeTope: false })
    expect(c.cierreUrl).toBe(`https://abc.supabase.co/storage/v1/object/sign/videos/${ORGANIZACION_PILOTO_ID}/${VIDEO_ID}/cierre.png?token=T`)
    expect(m.hosts).not.toContain('generativelanguage.googleapis.com')
  })

  it('el estimado depende de la duración: 15 s cuesta más que 8 s', async () => {
    const a = await (await estimar(mundo(), { promocionId: ID_PROMO, estilo: 'giro', duracionS: 8 })).json()
    const b = await (await estimar(mundo(), { promocionId: ID_PROMO, estilo: 'giro', duracionS: 15 })).json()
    expect(b.estimadoUsd).toBe(estimarVideo('gemini-omni-1.2-flash', 15))
    expect(b.estimadoUsd).toBeGreaterThan(a.estimadoUsd)
  })

  it('sin duración usa la de por defecto (8 s)', async () => {
    const c = await (await estimar(mundo(), { promocionId: ID_PROMO, estilo: 'ruta' })).json()
    expect(c.duracionS).toBe(8)
  })

  it('guarda una generación de VIDEO estimada que vence en 15 min, con el prompt fijo y sin foto ni promoción', async () => {
    const m = mundo()
    await estimar(m)
    const g = m.insertados.find((x) => x.tabla === 'generaciones')!.fila
    expect(g).toMatchObject({
      organizacion_id: ORGANIZACION_PILOTO_ID,
      tipo: 'video',
      motor: 'gemini-omni-1.2-flash',
      prompt: promptVideo('giro'),
      cantidad: 1,
      aspecto: '9:16',
      creado_por: 'u-1',
      costo_estimado_usd: estimarVideo('gemini-omni-1.2-flash', 8),
      vence_en: '2026-12-01T12:15:00.000Z',
    })
    expect(g.parametros).toMatchObject({ estilo: 'giro', duracionS: 8, resolucion: '720p', promocionId: ID_PROMO, videoId: VIDEO_ID })
    // Los checks de imágenes: foto y promoción quedan en la fila del video.
    expect(g.foto_id).toBeUndefined()
    expect(g.promocion_id).toBeUndefined()
    expect(g).not.toHaveProperty('estado')
  })

  it('guarda el reel pendiente con la foto, la versión aprobada y el cierre (ruta y hash)', async () => {
    const m = mundo()
    await estimar(m)
    const v = m.insertados.find((x) => x.tabla === 'videos')!.fila
    expect(v).toMatchObject({
      id: VIDEO_ID,
      organizacion_id: ORGANIZACION_PILOTO_ID,
      promocion_id: ID_PROMO,
      aprobacion_version: 3,
      generacion_id: GEN_ID,
      foto_id: ID_FOTO,
      estilo: 'giro',
      duracion_s: 8,
      resolucion: '720p',
      estado: 'pendiente',
      cierre_ruta: `${ORGANIZACION_PILOTO_ID}/${VIDEO_ID}/cierre.png`,
      creado_por: 'u-1',
    })
    expect(v.cierre_hash).toMatch(/^[0-9a-f]{64}$/)
    expect(m.subidas).toEqual([{ bucket: 'videos', ruta: `${ORGANIZACION_PILOTO_ID}/${VIDEO_ID}/cierre.png` }])
  })

  it('un precio, un tope o un usuario en el body se ignoran', async () => {
    const m = mundo()
    await estimar(m, { promocionId: ID_PROMO, estilo: 'giro', duracionS: 8, costo_estimado_usd: 0, estimadoUsd: 0, tope: 9999, creado_por: 'otro' })
    const g = m.insertados.find((x) => x.tabla === 'generaciones')!.fila
    expect(g.costo_estimado_usd).toBe(estimarVideo('gemini-omni-1.2-flash', 8))
    expect(g.creado_por).toBe('u-1')
  })

  it('avisa si no entra en lo que queda del mes', async () => {
    const c = await (await estimar(mundo({ gastado: 9.8 }))).json()
    expect(c.excedeTope).toBe(true)
    expect(c.restanteUsd).toBeCloseTo(0.2, 6)
  })
})

describe('estimar un reel: acceso y validaciones (cero escrituras)', () => {
  const sinEscrituras = (m: ReturnType<typeof mundo>) => {
    expect(m.insertados).toHaveLength(0)
    expect(m.subidas).toHaveLength(0)
  }

  it('sin sesión 401; lector 403', async () => {
    const a = mundo()
    expect((await estimar(a, undefined, entorno, null)).status).toBe(401)
    const b = mundo({ rol: 'lector' })
    expect((await estimar(b)).status).toBe(403)
    sinEscrituras(b)
  })

  it('sin GEMINI_API_KEY o sin tope es 503, sin tocar nada', async () => {
    const m = mundo()
    expect((await estimar(m, undefined, { ...entorno, GEMINI_API_KEY: undefined })).status).toBe(503)
    expect((await estimar(m, undefined, { ...entorno, PRESUPUESTO_MENSUAL_USD: 'abc' })).status).toBe(503)
    expect(m.f).not.toHaveBeenCalled()
  })

  it('un MODELO_VIDEO sin precio es 500 antes de escribir', async () => {
    const m = mundo()
    const r = await estimar(m, undefined, { ...entorno, MODELO_VIDEO: 'veo-3.1-generate-preview' })
    expect(r.status).toBe(500)
    expect(m.f).not.toHaveBeenCalled()
  })

  it.each([
    ['promocionId inválido', { promocionId: 'x', estilo: 'giro', duracionS: 8 }],
    ['estilo inexistente', { promocionId: ID_PROMO, estilo: 'volando', duracionS: 8 }],
    ['duración que no se ofrece', { promocionId: ID_PROMO, estilo: 'giro', duracionS: 10 }],
    ['duración como texto', { promocionId: ID_PROMO, estilo: 'giro', duracionS: '8' }],
    ['cuerpo vacío', null],
  ])('400 con %s', async (_n, cuerpo) => {
    const m = mundo()
    expect((await estimar(m, cuerpo)).status).toBe(400)
    sinEscrituras(m)
  })

  it('una promoción que no existe es 404', async () => {
    const m = mundo({ promo: null })
    expect((await estimar(m)).status).toBe(404)
    sinEscrituras(m)
  })

  it.each(['borrador', 'descartada'])('una promoción %s es 409: hay que aprobarla primero', async (estado) => {
    const m = mundo({ promo: aprobada({ estado } as never) })
    const r = await estimar(m)
    expect(r.status).toBe(409)
    sinEscrituras(m)
  })

  it('una placa de varias motos es 422 (todavía no)', async () => {
    const m = mundo({ promo: aprobada({ motos_extra: [{ fotoId: ID_FOTO, modelo: 'X', precio: { moneda: 'ARS', monto: 1 }, promo: { tipo: 'ninguna', detalle: '' } }] } as never) })
    const r = await estimar(m)
    expect(r.status).toBe(422)
    sinEscrituras(m)
  })

  it('si la foto se borró es 410', async () => {
    const m = mundo({ foto: { ruta: null, borrada_en: '2026-11-01T00:00:00Z' } })
    expect((await estimar(m)).status).toBe(410)
    sinEscrituras(m)
  })

  it('si el cierre no se puede armar devuelve ese error y no escribe', async () => {
    const m = mundo()
    const r = await manejarEstimacionVideo(pedido(), entorno, m.f, { armarCierre: async () => Response.json({ error: 'sin placa' }, { status: 422 }), ahora, nuevoId: () => VIDEO_ID })
    expect(r.status).toBe(422)
    sinEscrituras(m)
  })

  it('un error interno es 500 sin la clave', async () => {
    const m = mundo()
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const r = await manejarEstimacionVideo(pedido(), entorno, m.f, { armarCierre: async () => { throw new Error(`boom ${CLAVE}`) }, ahora, nuevoId: () => VIDEO_ID })
    expect(r.status).toBe(500)
    expect(JSON.stringify(await r.json())).not.toContain(CLAVE)
    spy.mockRestore()
  })
})
