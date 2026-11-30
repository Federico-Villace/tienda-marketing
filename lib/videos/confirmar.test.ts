import { describe, it, expect, vi } from 'vitest'
import { HEADER_USUARIO } from '../auth/acceso'
import { ORGANIZACION_PILOTO_ID } from '../organizacion'
import { manejarConfirmacionVideo } from './confirmar'
import { estimarVideo } from './precios'
import { promptVideo } from './prompt'

const VIDEO_ID = '99999999-9999-4999-8999-999999999999'
const GEN_ID = '88888888-8888-4888-8888-888888888888'
const FOTO_ID = '11111111-1111-4111-8111-111111111111'
const CLAVE = 'AIza-SECRETISIMA-1234'
const entorno = { NEXT_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_xyz', GEMINI_API_KEY: CLAVE, PRESUPUESTO_MENSUAL_USD: '10' }
const MOTOR = 'gemini-omni-1.2-flash'

const video = (o: Record<string, unknown> = {}) => ({
  id: VIDEO_ID, organizacion_id: ORGANIZACION_PILOTO_ID, promocion_id: 'p1', aprobacion_version: 1, generacion_id: GEN_ID, foto_id: FOTO_ID,
  estilo: 'giro', duracion_s: 8, resolucion: '720p', estado: 'pendiente', interaccion_id: null, clip_ruta: null,
  cierre_ruta: `${ORGANIZACION_PILOTO_ID}/${VIDEO_ID}/cierre.png`, cierre_hash: 'h', video_ruta: null, error: null, aprobado: false,
  iniciado_en: null, terminado_en: null, creado_en: '2026-12-01T12:00:00Z', ...o,
})
const generacion = (o: Record<string, unknown> = {}) => ({
  id: GEN_ID, tipo: 'video', estado: 'estimada', motor: MOTOR, prompt: promptVideo('giro'), costo_estimado_usd: estimarVideo(MOTOR, 8), ...o,
})

type Mundo = {
  rol?: string | null
  video?: Record<string, unknown> | null
  gen?: Record<string, unknown> | null
  foto?: Record<string, unknown> | null
  fotoBytes?: number[]
  cierreFalta?: boolean
  confirmar?: () => Response
  gastado?: number
}
function mundo(o: Mundo = {}) {
  const log: string[] = []
  const f = vi.fn<typeof fetch>(async (u, init) => {
    const url = new URL(String(u))
    const p = url.pathname
    const metodo = init?.method ?? 'GET'
    if (url.hostname === 'generativelanguage.googleapis.com') { log.push('gemini'); throw new Error('Gemini no se toca en la ruta') }
    if (p === '/rest/v1/miembros') return Response.json(o.rol === null ? [] : [{ rol: o.rol ?? 'director' }])
    if (p === '/rest/v1/videos' && metodo === 'GET') return Response.json(o.video === null ? [] : [o.video ?? video()])
    if (p === '/rest/v1/generaciones' && metodo === 'GET') return Response.json(o.gen === null ? [] : [o.gen ?? generacion()])
    if (p === '/rest/v1/fotos') return Response.json(o.foto === null ? [] : [o.foto ?? { ruta: 'o/f.jpg', borrada_en: null }])
    if (p === '/storage/v1/object/authenticated/fotos/o/f.jpg') { log.push('descarga:foto'); return new Response(new Uint8Array(o.fotoBytes ?? [1, 2, 3])) }
    if (p.startsWith('/storage/v1/object/authenticated/videos/')) {
      log.push('descarga:cierre')
      return o.cierreFalta ? new Response('{"message":"no"}', { status: 404 }) : new Response(new Uint8Array([7, 7]))
    }
    if (p === '/rest/v1/rpc/confirmar_generacion') { log.push('rpc:confirmar'); return (o.confirmar ?? (() => Response.json(generacion({ estado: 'confirmada' }))))() }
    if (p === '/rest/v1/rpc/gasto_generaciones_mes') return Response.json(o.gastado ?? 0)
    if (p === '/rest/v1/generaciones' && metodo === 'PATCH') { log.push(`generaciones:${JSON.parse(String(init!.body)).estado}`); return new Response(null, { status: 204 }) }
    if (p === '/rest/v1/videos' && metodo === 'PATCH') { log.push(`videos:${JSON.parse(String(init!.body)).estado}`); return Response.json([{ id: VIDEO_ID }]) }
    throw new Error(`URL inesperada: ${metodo} ${url}`)
  })
  return { f, log }
}

const pedido = (cuerpo: unknown = {}, usuario: string | null = 'u-1') =>
  new Request(`https://app.ejemplo.com/api/videos/${VIDEO_ID}/confirmar`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(usuario ? { [HEADER_USUARIO]: usuario } : {}) },
    body: JSON.stringify(cuerpo),
  })

function correr(m: ReturnType<typeof mundo>, o: { cuerpo?: unknown; id?: string; e?: Record<string, string | undefined>; usuario?: string | null } = {}) {
  const programadas: (() => Promise<void>)[] = []
  const ejecutar = vi.fn(async () => {})
  const promesa = manejarConfirmacionVideo(pedido(o.cuerpo, o.usuario === undefined ? 'u-1' : o.usuario), o.id ?? VIDEO_ID, o.e ?? entorno, m.f, {
    programar: (fn) => { programadas.push(fn) },
    ejecutar,
    armarReel: async () => new Uint8Array(),
  })
  return { promesa, programadas, ejecutar }
}
const rpcFalla = (status: number) => () => new Response(JSON.stringify({ message: 'x' }), { status })

describe('REGLA #3: sin confirmar no hay gasto', () => {
  it.each([
    ['402 tope excedido', rpcFalla(402), 402],
    ['409 segundo click', rpcFalla(409), 409],
    ['410 vencida', rpcFalla(410), 410],
    ['404 inexistente', rpcFalla(404), 404],
  ])('%s: no se programa nada ni se toca Gemini', async (_n, confirmar, status) => {
    const m = mundo({ confirmar, gastado: 9.9 })
    const c = correr(m)
    const r = await c.promesa
    expect(r.status).toBe(status)
    expect(c.programadas).toHaveLength(0)
    expect(m.log).not.toContain('gemini')
    expect(m.log.filter((x) => x.startsWith('generaciones:') || x.startsWith('videos:'))).toEqual([])
  })

  it('el 402 trae el tope, lo gastado, lo que queda y lo que cuesta el reel', async () => {
    const m = mundo({ confirmar: rpcFalla(402), gastado: 9.9 })
    const r = await correr(m).promesa
    expect(await r.json()).toMatchObject({ topeUsd: 10, gastadoUsd: 9.9, restanteUsd: 0.1, estimadoUsd: estimarVideo(MOTOR, 8) })
  })

  it('la RPC recibe el tope del ENTORNO y el usuario de la sesión, nunca del cliente', async () => {
    const m = mundo()
    const c = correr(m, { cuerpo: { tope: 9999, p_tope: 9999, usuario: 'otro', costo: 0 }, usuario: 'u-7' })
    await c.promesa
    const llamada = m.f.mock.calls.find(([u]) => String(u).includes('rpc/confirmar_generacion'))!
    expect(JSON.parse(String(llamada[1]!.body))).toEqual({ p_id: GEN_ID, p_tope: 10, p_usuario: 'u-7' })
  })

  it('202: confirma ANTES de programar el trabajo y deja la generación corriendo y el reel generando', async () => {
    const m = mundo()
    const c = correr(m)
    const r = await c.promesa
    expect(r.status).toBe(202)
    expect(await r.json()).toMatchObject({ estado: 'generando', videoId: VIDEO_ID })
    expect(m.log).toEqual(['descarga:foto', 'descarga:cierre', 'rpc:confirmar', 'generaciones:corriendo', 'videos:generando'])
    expect(c.programadas).toHaveLength(1)
    // Responder no ejecuta el trabajo: eso lo hace after().
    expect(c.ejecutar).not.toHaveBeenCalled()
  })

  it('lo programado ejecuta el reel con la foto, el cierre y el prompt GUARDADOS (no los del cliente)', async () => {
    const m = mundo()
    const c = correr(m, { cuerpo: { prompt: 'haceme otra cosa', estilo: 'ciudad' } })
    await c.promesa
    await c.programadas[0]!()
    const [deps, entrada] = c.ejecutar.mock.calls[0] as unknown as [any, any]
    expect(deps.apiKey).toBe(CLAVE)
    expect(entrada.video).toMatchObject({ id: VIDEO_ID, duracion_s: 8, estilo: 'giro' })
    expect(entrada.gen).toMatchObject({ id: GEN_ID, motor: MOTOR, prompt: promptVideo('giro') })
    expect([...entrada.foto.bytes]).toEqual([1, 2, 3])
    expect([...entrada.cierrePng]).toEqual([7, 7])
  })

  it('un precio que cambió desde la estimación es 409 sin RPC', async () => {
    const m = mundo({ gen: generacion({ costo_estimado_usd: 0.0001 }) })
    const c = correr(m)
    const r = await c.promesa
    expect(r.status).toBe(409)
    expect((await r.json()).error).toMatch(/precio cambi/i)
    expect(m.log).not.toContain('rpc:confirmar')
  })

  it('un reel de 15 s se recalcula con 15 s (el precio depende de la duración)', async () => {
    const m = mundo({ video: video({ duracion_s: 15 }), gen: generacion({ costo_estimado_usd: estimarVideo(MOTOR, 15) }) })
    const c = correr(m)
    expect((await c.promesa).status).toBe(202)
    const malo = mundo({ video: video({ duracion_s: 15 }), gen: generacion({ costo_estimado_usd: estimarVideo(MOTOR, 8) }) })
    expect((await correr(malo).promesa).status).toBe(409)
  })

  it('un motor sin precio es 500 sin RPC', async () => {
    const m = mundo({ gen: generacion({ motor: 'veo-3.1-generate-preview' }) })
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect((await correr(m).promesa).status).toBe(500)
    expect(m.log).not.toContain('rpc:confirmar')
    spy.mockRestore()
  })

  it('una generación que no es de video no se confirma por acá', async () => {
    const m = mundo({ gen: generacion({ tipo: 'imagen' }) })
    expect((await correr(m).promesa).status).toBe(422)
    expect(m.log).not.toContain('rpc:confirmar')
  })

  it('un reel que ya no está pendiente es 409 (ya se confirmó): sin RPC', async () => {
    const m = mundo({ video: video({ estado: 'generando' }) })
    const r = await correr(m).promesa
    expect(r.status).toBe(409)
    expect(m.log).not.toContain('rpc:confirmar')
  })

  it('S5.4 dos clicks seguidos: uno confirma y el otro recibe 409; se programa UN solo trabajo', async () => {
    let tomada = false
    const m = mundo({ confirmar: () => (tomada ? new Response('{"message":"Ya se confirmó"}', { status: 409 }) : ((tomada = true), Response.json(generacion({ estado: 'confirmada' })))) })
    const a = correr(m)
    const b = correr(m)
    const [ra, rb] = await Promise.all([a.promesa, b.promesa])
    expect([ra.status, rb.status].sort()).toEqual([202, 409])
    expect(a.programadas.length + b.programadas.length).toBe(1)
  })
})

describe('lo que se verifica ANTES de la compuerta', () => {
  it('foto borrada: 410 sin RPC', async () => {
    const m = mundo({ foto: { ruta: null, borrada_en: '2026-11-01T00:00:00Z' } })
    expect((await correr(m).promesa).status).toBe(410)
    expect(m.log).not.toContain('rpc:confirmar')
  })
  it('foto vacía o cierre que falta en Storage: no se confirma nada', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const a = mundo({ fotoBytes: [] })
    expect((await correr(a).promesa).status).toBe(500)
    expect(a.log).not.toContain('rpc:confirmar')
    const b = mundo({ cierreFalta: true })
    expect((await correr(b).promesa).status).toBeGreaterThanOrEqual(410)
    expect(b.log).not.toContain('rpc:confirmar')
    spy.mockRestore()
  })
})

describe('acceso', () => {
  it('sin sesión 401, lector 403: cero llamadas a nada más', async () => {
    const a = mundo()
    expect((await correr(a, { usuario: null }).promesa).status).toBe(401)
    const b = mundo({ rol: 'lector' })
    const c = correr(b)
    expect((await c.promesa).status).toBe(403)
    expect(c.programadas).toHaveLength(0)
    expect(b.log).toEqual([])
  })
  it('sin GEMINI_API_KEY o sin tope es 503', async () => {
    const m = mundo()
    expect((await correr(m, { e: { ...entorno, GEMINI_API_KEY: undefined } }).promesa).status).toBe(503)
    expect((await correr(m, { e: { ...entorno, PRESUPUESTO_MENSUAL_USD: '' } }).promesa).status).toBe(503)
    expect(m.f).not.toHaveBeenCalled()
  })
  it('un id que no es UUID o de otra organización es 404', async () => {
    const m = mundo()
    expect((await correr(m, { id: 'x' }).promesa).status).toBe(404)
    expect((await correr(mundo({ video: null })).promesa).status).toBe(404)
  })
})
