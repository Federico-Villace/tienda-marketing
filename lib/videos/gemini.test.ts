import { describe, it, expect, vi } from 'vitest'
import { ErrorGemini } from '../productor/gemini'
import { pedirVideo, PRESUPUESTO_VIDEO_MS, TIMEOUT_VIDEO_MS, type PedidoVideo } from './gemini'

const CLAVE = 'AIza-clave-secreta-123'
const HOST = 'https://generativelanguage.googleapis.com'
const MP4 = [0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70]
const b64 = (bytes: number[]) => Buffer.from(bytes).toString('base64')
const FOTO = new Uint8Array([0xff, 0xd8, 0xff, 0xd9])

const pedido = (o: Partial<PedidoVideo> = {}): PedidoVideo => ({
  apiKey: CLAVE,
  modelo: 'gemini-omni-1.2-flash',
  prompt: 'Animate the exact motorcycle',
  foto: { bytes: FOTO, mimeType: 'image/jpeg' },
  duracionS: 8,
  resolucion: '720p',
  ...o,
})

const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status })
const inline = (extra: object = {}) =>
  json({
    id: 'int-1',
    status: 'completed',
    steps: [{ type: 'model_output', content: [{ type: 'video', data: b64(MP4), mime_type: 'video/mp4' }] }],
    usage: { total_input_tokens: 1200, total_output_tokens: 46336, output_tokens_by_modality: [{ modality: 'video', tokens: 46336 }] },
    ...extra,
  })
const conUri = (uri: string) =>
  json({ id: 'int-2', status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'video', uri, mime_type: 'video/mp4' }] }], usage: { total_input_tokens: 10 } })

const deps = (f: ReturnType<typeof vi.fn>) => ({ f: f as unknown as typeof fetch, esperar: vi.fn(async () => {}), ahora: () => 0 })
const llamada = (f: ReturnType<typeof vi.fn>, i = 0) => f.mock.calls[i] as unknown as [string, RequestInit]

describe('pedirVideo: request', () => {
  it('POST a interactions con la clave SOLO en el header', async () => {
    const f = vi.fn(async () => inline())
    await pedirVideo(pedido(), deps(f))
    const [url, init] = llamada(f)
    expect(url).toBe(`${HOST}/v1beta/interactions`)
    expect(url).not.toContain(CLAVE)
    expect(init.method).toBe('POST')
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe(CLAVE)
    expect(String(init.body)).not.toContain(CLAVE)
  })

  // Gemini responde 400 "store=true is required when response format has video delivery set to URI".
  it('el body exacto: prompt + foto, video 9:16 en 720p, duración "8s", entrega por uri y store:true', async () => {
    const f = vi.fn(async () => inline())
    await pedirVideo(pedido(), deps(f))
    expect(JSON.parse(String(llamada(f)[1].body))).toEqual({
      model: 'gemini-omni-1.2-flash',
      input: [
        { type: 'text', text: 'Animate the exact motorcycle' },
        { type: 'image', mime_type: 'image/jpeg', data: Buffer.from(FOTO).toString('base64') },
      ],
      response_format: { type: 'video', aspect_ratio: '9:16', resolution: '720p', duration: '8s', delivery: 'uri' },
      store: true,
    })
  })

  it('con 15 segundos pide "15s"', async () => {
    const f = vi.fn(async () => inline())
    await pedirVideo(pedido({ duracionS: 15 }), deps(f))
    expect(JSON.parse(String(llamada(f)[1].body)).response_format.duration).toBe('15s')
  })

  it('el timeout por defecto es el de las constantes (230 s)', () => {
    expect(TIMEOUT_VIDEO_MS).toBe(230_000)
  })
})

describe('pedirVideo: respuesta', () => {
  it('video en línea (base64): devuelve los bytes, el mime, el usage y el id de la interacción', async () => {
    const f = vi.fn(async () => inline())
    const r = await pedirVideo(pedido(), deps(f))
    expect('bytes' in r).toBe(true)
    if (!('bytes' in r)) return
    expect([...r.bytes]).toEqual(MP4)
    expect(r.mimeType).toBe('video/mp4')
    expect(r.interaccionId).toBe('int-1')
    expect(r.usage?.total_output_tokens).toBe(46336)
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('video por uri: espera a ACTIVE y lo baja con la clave en el header', async () => {
    const uri = `${HOST}/v1beta/files/abc123:download?alt=media`
    const f = vi.fn(async (u: string) => {
      if (u.endsWith('/interactions')) return conUri(uri)
      if (u === `${HOST}/v1beta/files/abc123`) return f.mock.calls.filter(([x]) => x === u).length < 2 ? json({ state: 'PROCESSING' }) : json({ state: 'ACTIVE' })
      if (u === uri) return new Response(new Uint8Array(MP4), { status: 200 })
      throw new Error(`inesperada ${u}`)
    })
    const d = deps(f)
    const r = await pedirVideo(pedido(), d)
    if (!('bytes' in r)) throw new Error('esperaba bytes')
    expect([...r.bytes]).toEqual(MP4)
    expect(r.interaccionId).toBe('int-2')
    expect(d.esperar).toHaveBeenCalledTimes(1)
    for (const [i, c] of f.mock.calls.entries()) {
      if (i === 0) continue
      expect(((c as unknown as [string, RequestInit])[1].headers as Record<string, string>)['x-goog-api-key']).toBe(CLAVE)
    }
    // La clave nunca viaja en la URL.
    for (const [u] of f.mock.calls) expect(String(u)).not.toContain(CLAVE)
  })

  it('una uri de OTRO host se rechaza y la clave no se le manda a nadie más', async () => {
    const f = vi.fn(async (u: string) => (u.endsWith('/interactions') ? conUri('https://malo.example.com/v1beta/files/x:download?alt=media') : json({})))
    await expect(pedirVideo(pedido(), deps(f))).rejects.toMatchObject({ name: 'ErrorGemini' })
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('un archivo FAILED es un error', async () => {
    const uri = `${HOST}/v1beta/files/abc:download?alt=media`
    const f = vi.fn(async (u: string) => (u.endsWith('/interactions') ? conUri(uri) : json({ state: 'FAILED' })))
    await expect(pedirVideo(pedido(), deps(f))).rejects.toBeInstanceOf(ErrorGemini)
  })

  it('si el archivo no queda ACTIVE a tiempo corta con 504 (el presupuesto de espera se acaba)', async () => {
    const uri = `${HOST}/v1beta/files/abc:download?alt=media`
    let t = 0
    const f = vi.fn(async (u: string) => (u.endsWith('/interactions') ? conUri(uri) : json({ state: 'PROCESSING' })))
    const d = { f: f as unknown as typeof fetch, esperar: vi.fn(async () => { t += 3000 }), ahora: () => t }
    await expect(pedirVideo(pedido(), d)).rejects.toMatchObject({ status: 504 })
    expect(f.mock.calls.length).toBeLessThan(30)
  })

  it('el presupuesto total del pedido acota la espera del archivo (la función tiene un maxDuration)', async () => {
    const uri = `${HOST}/v1beta/files/abc:download?alt=media`
    let t = 0
    const f = vi.fn(async (u: string) => (u.endsWith('/interactions') ? conUri(uri) : json({ state: 'PROCESSING' })))
    const d = { f: f as unknown as typeof fetch, esperar: vi.fn(async () => { t += 3000 }), ahora: () => t }
    await expect(pedirVideo(pedido({ presupuestoMs: 7000 }), d)).rejects.toMatchObject({ status: 504 })
    // 1 pedido + como mucho 4 consultas del archivo (0, 3, 6 y 9 s): nunca los 20 intentos de la espera máxima.
    expect(f.mock.calls.length).toBeLessThanOrEqual(5)
  })

  it('el presupuesto por defecto deja margen bajo los 300 s de la ruta', () => {
    expect(PRESUPUESTO_VIDEO_MS).toBeLessThan(300_000)
    expect(PRESUPUESTO_VIDEO_MS).toBeGreaterThan(TIMEOUT_VIDEO_MS)
  })

  it('sin video en la respuesta (bloqueo de seguridad) devuelve sinVideo con el usage', async () => {
    const f = vi.fn(async () => json({ status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: 'no' }] }], errors: [{ message: 'bloqueado' }], usage: { total_input_tokens: 5 } }))
    const r = await pedirVideo(pedido(), deps(f))
    expect(r).toMatchObject({ sinVideo: 'bloqueado', usage: { total_input_tokens: 5 } })
  })

  it('un video vacío es sinVideo', async () => {
    const f = vi.fn(async () => json({ status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'video', data: '', mime_type: 'video/mp4' }] }] }))
    const r = await pedirVideo(pedido(), deps(f))
    expect('sinVideo' in r).toBe(true)
  })

  it('un mime que no es mp4 es sinVideo', async () => {
    const f = vi.fn(async () => json({ steps: [{ type: 'model_output', content: [{ type: 'video', data: b64(MP4), mime_type: 'video/webm' }] }] }))
    expect('sinVideo' in (await pedirVideo(pedido(), deps(f)))).toBe(true)
  })
})

describe('pedirVideo: errores', () => {
  it.each([429, 500, 503])('un %i de Gemini es ErrorGemini con ese status', async (status) => {
    const f = vi.fn(async () => json({ error: { message: 'cuota' } }, status))
    await expect(pedirVideo(pedido(), deps(f))).rejects.toMatchObject({ name: 'ErrorGemini', status })
  })

  it('la clave y la foto nunca aparecen en un mensaje de error', async () => {
    const foto = Buffer.from(FOTO).toString('base64')
    const f = vi.fn(async () => json({ error: { message: `clave ${CLAVE} foto ${foto}` } }, 400))
    const e = await pedirVideo(pedido(), deps(f)).catch((x: Error) => x)
    expect((e as Error).message).not.toContain(CLAVE)
    expect((e as Error).message).not.toContain(foto)
  })

  it('un timeout es 504', async () => {
    const f = vi.fn(async () => {
      throw Object.assign(new Error('x'), { name: 'TimeoutError' })
    })
    await expect(pedirVideo(pedido(), deps(f))).rejects.toMatchObject({ status: 504 })
  })

  it('un corte de red es 502 sin el mensaje original', async () => {
    const f = vi.fn(async () => {
      throw new Error(`falló ${CLAVE}`)
    })
    const e = await pedirVideo(pedido(), deps(f)).catch((x: Error) => x)
    expect(e).toMatchObject({ status: 502 })
    expect((e as Error).message).not.toContain(CLAVE)
  })

  it('una respuesta que no es JSON es 502', async () => {
    const f = vi.fn(async () => new Response('<html>', { status: 200 }))
    await expect(pedirVideo(pedido(), deps(f))).rejects.toMatchObject({ status: 502 })
  })
})
