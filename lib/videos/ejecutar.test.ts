import { describe, it, expect, vi } from 'vitest'
import { ErrorGemini } from '../productor/gemini'
import { ORGANIZACION_PILOTO_ID } from '../organizacion'
import { ejecutarVideo, type EntradaEjecucion } from './ejecutar'
import { costoDeUsoVideo, estimarVideo } from './precios'

const CLAVE = 'AIza-SECRETISIMA-1234'
const s = { url: 'https://abc.supabase.co', secretKey: 'sb_secret_xyz' }
const MOTOR = 'gemini-omni-1.2-flash'
const ESTIMADO = estimarVideo(MOTOR, 8)
const USO = { total_input_tokens: 2000, total_output_tokens: 46336, output_tokens_by_modality: [{ modality: 'video', tokens: 46336 }] }
const COSTO_REAL = costoDeUsoVideo(MOTOR, USO, 8, true).usd

const entrada = (): EntradaEjecucion => ({
  video: { id: 'v1', duracion_s: 8, resolucion: '720p', estilo: 'giro' },
  gen: { id: 'g1', motor: MOTOR, prompt: 'prompt fijo', costo_estimado_usd: ESTIMADO },
  foto: { bytes: new Uint8Array([1]), mimeType: 'image/jpeg' },
  cierrePng: new Uint8Array([7, 7]),
})

type Mundo = { subidaClipFalla?: boolean; transicionVacia?: string[] }
function mundo(o: Mundo = {}) {
  const log: string[] = []
  const parches: { tabla: string; filtros: Record<string, string>; cuerpo: any }[] = []
  const subidas: string[] = []
  const f = vi.fn<typeof fetch>(async (u, init) => {
    const url = new URL(String(u))
    const p = url.pathname
    const metodo = init?.method ?? 'GET'
    if (p.startsWith('/storage/v1/object/videos/')) {
      const ruta = p.replace('/storage/v1/object/videos/', '')
      if (o.subidaClipFalla && ruta.endsWith('clip.mp4')) return new Response('{"message":"x"}', { status: 500 })
      subidas.push(ruta)
      log.push(`subida:${ruta.split('/').pop()!.replace(/-.*\./, '.')}`)
      return new Response('{}', { status: 200 })
    }
    if (metodo === 'PATCH') {
      const tabla = p.replace('/rest/v1/', '')
      const cuerpo = JSON.parse(String(init!.body))
      const filtros = Object.fromEntries(url.searchParams.entries())
      parches.push({ tabla, filtros, cuerpo })
      log.push(`${tabla}:${cuerpo.estado}`)
      if (tabla === 'videos') return Response.json(o.transicionVacia?.includes(cuerpo.estado) ? [] : [{ id: 'v1' }])
      return new Response(null, { status: 204 })
    }
    throw new Error(`URL inesperada: ${metodo} ${url}`)
  })
  return { f, log, parches, subidas }
}

const MP4 = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70])
const ok = () => vi.fn(async (..._a: unknown[]) => ({ bytes: MP4, mimeType: 'video/mp4' as const, usage: USO, interaccionId: 'int-1' }))
const armarOk = () => vi.fn(async () => new Uint8Array([9, 9, 9]))

const correr = (m: ReturnType<typeof mundo>, extra: Partial<Parameters<typeof ejecutarVideo>[0]> = {}) =>
  ejecutarVideo({ supabase: s, apiKey: CLAVE, f: m.f, pedirVideo: ok(), armarReel: armarOk(), ahora: () => 1_000, ...extra }, entrada())

describe('ejecutarVideo: camino feliz', () => {
  it('generando → clip guardado → generación cerrada ok con el costo real → armando → listo', async () => {
    const m = mundo()
    await correr(m)
    expect(m.log).toEqual(['subida:clip.mp4', 'generaciones:ok', 'videos:armando', 'subida:reel.mp4', 'videos:listo'])
  })

  it('el costo real sale del usage, nunca del estimado', async () => {
    const m = mundo()
    await correr(m)
    const g = m.parches.find((x) => x.tabla === 'generaciones')!
    expect(g.filtros.id).toBe('eq.g1')
    expect(g.cuerpo).toMatchObject({ estado: 'ok', costo_real_usd: COSTO_REAL, error: null })
    expect(COSTO_REAL).not.toBe(ESTIMADO)
  })

  it('manda a Gemini el prompt guardado, la foto, la duración y la resolución del reel', async () => {
    const pedir = ok()
    await correr(mundo(), { pedirVideo: pedir })
    expect(pedir.mock.calls[0]![0]).toMatchObject({ apiKey: CLAVE, modelo: MOTOR, prompt: 'prompt fijo', duracionS: 8, resolucion: '720p' })
  })

  it('cada cambio de estado está CONDICIONADO al estado anterior (dos ejecuciones no se pisan)', async () => {
    const m = mundo()
    await correr(m)
    const v = m.parches.filter((x) => x.tabla === 'videos')
    expect(v.map((x) => [x.cuerpo.estado, x.filtros.estado])).toEqual([['armando', 'eq.generando'], ['listo', 'eq.armando']])
    expect(v[0]!.cuerpo).toMatchObject({ clip_ruta: `${ORGANIZACION_PILOTO_ID}/v1/clip.mp4`, interaccion_id: 'int-1' })
    expect(v[1]!.cuerpo).toMatchObject({ error: null })
    expect(v[1]!.cuerpo.video_ruta).toMatch(new RegExp(`^${ORGANIZACION_PILOTO_ID}/v1/reel-.*\\.mp4$`))
    expect(v[1]!.cuerpo.terminado_en).toBeTruthy()
  })

  it('arma con el clip de la IA y la placa de cierre (los bytes que llegaron)', async () => {
    const armar = armarOk()
    await correr(mundo(), { armarReel: armar })
    expect(armar).toHaveBeenCalledWith(MP4, new Uint8Array([7, 7]))
  })
})

describe('ejecutarVideo: si Gemini falla', () => {
  it('un timeout (504) puede haberse cobrado: se registra el ESTIMADO como real y el reel falla', async () => {
    const m = mundo()
    await correr(m, { pedirVideo: vi.fn(async () => { throw new ErrorGemini(504, 'Gemini tardó demasiado.') }) })
    expect(m.log).toEqual(['generaciones:error', 'videos:fallido'])
    expect(m.parches[0]!.cuerpo).toMatchObject({ estado: 'error', costo_real_usd: ESTIMADO })
    expect(m.parches[1]!.filtros.estado).toBe('eq.generando')
    expect(m.parches[1]!.cuerpo.error).toMatch(/tard/i)
  })

  it.each([429, 500, 400])('un %i no tuvo respuesta: costo real 0', async (status) => {
    const m = mundo()
    await correr(m, { pedirVideo: vi.fn(async () => { throw new ErrorGemini(status, 'x') }) })
    expect(m.parches[0]!.cuerpo).toMatchObject({ estado: 'error', costo_real_usd: 0 })
  })

  it('sin video (bloqueo de seguridad) cierra en error con lo que informe el usage y explica por qué', async () => {
    const m = mundo()
    await correr(m, { pedirVideo: vi.fn(async () => ({ sinVideo: 'Bloqueado por seguridad', usage: { total_input_tokens: 1000 } })) })
    expect(m.parches[0]!.cuerpo).toMatchObject({ estado: 'error', costo_real_usd: 0.0015 })
    expect(m.parches[1]!.cuerpo).toMatchObject({ estado: 'fallido', error: 'Bloqueado por seguridad' })
    expect(m.subidas).toHaveLength(0)
  })

  it('un error raro de Gemini no arrastra la clave al mensaje del reel', async () => {
    const m = mundo()
    await correr(m, { pedirVideo: vi.fn(async () => { throw new Error(`falló ${CLAVE}`) }) })
    expect(JSON.stringify(m.parches)).not.toContain(CLAVE)
  })
})

describe('ejecutarVideo: si falla lo nuestro', () => {
  it('no se pudo guardar el clip: se cobró igual, así que cierra en error con el costo real y el reel falla', async () => {
    const m = mundo({ subidaClipFalla: true })
    await correr(m)
    expect(m.parches[0]!.cuerpo).toMatchObject({ estado: 'error', costo_real_usd: COSTO_REAL })
    expect(m.parches.at(-1)!.cuerpo).toMatchObject({ estado: 'fallido' })
    expect(m.log).not.toContain('videos:armando')
  })

  it('falla ffmpeg: el clip ya está pagado y guardado (generación ok); el reel queda fallido para armar de nuevo gratis', async () => {
    const m = mundo()
    await correr(m, { armarReel: vi.fn(async () => { throw new Error('ffmpeg') }) })
    expect(m.log).toEqual(['subida:clip.mp4', 'generaciones:ok', 'videos:armando', 'videos:fallido'])
    const ultimo = m.parches.at(-1)!
    expect(ultimo.filtros.estado).toBe('eq.armando')
    expect(ultimo.cuerpo.error).toMatch(/armar/i)
    // No se vuelve a tocar la generación: no se cobra dos veces.
    expect(m.parches.filter((x) => x.tabla === 'generaciones')).toHaveLength(1)
  })

  it('si otro proceso ya movió el reel (se venció), no arma ni pisa: solo deja anotado el clip', async () => {
    const m = mundo({ transicionVacia: ['armando'] })
    const armar = armarOk()
    await correr(m, { armarReel: armar })
    expect(armar).not.toHaveBeenCalled()
    expect(m.log).not.toContain('videos:listo')
  })

  it('nunca tira, aunque la base falle en todo', async () => {
    const f = vi.fn<typeof fetch>(async () => new Response('{"message":"caído"}', { status: 500 }))
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(ejecutarVideo({ supabase: s, apiKey: CLAVE, f, pedirVideo: ok(), armarReel: armarOk(), ahora: () => 1 }, entrada())).resolves.toBeUndefined()
    spy.mockRestore()
  })
})
