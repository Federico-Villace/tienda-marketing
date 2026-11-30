/**
 * Cliente de la Interactions API de Gemini para VIDEO (modelo Omni), con fetch inyectado y sin SDK.
 *
 * Una request = un clip de la moto, desde la foto real, en modo SÍNCRONO (la documentación lo recomienda: sin
 * `background`). Va con `store: true` porque Gemini lo exige para entregar por `uri` (400 si no); Google guarda la
 * interacción (foto de la moto y clip) por su plazo de retención. La entrega inline evitaría eso, pero la doc la limita
 * a videos chicos (< 4 MB) y un reel de 15 s la pasa. La clave viaja SOLO en el header x-goog-api-key, nunca en la URL ni en el body, y no
 * aparece en ningún error. El video vuelve por `uri` (archivo de Google): antes de bajarlo se verifica que el host sea
 * el de Google, para no mandarle la clave a otro lado.
 *
 * Los tiempos son constantes con nombre porque la latencia real NO está medida todavía (riesgo R54): si el clip tarda
 * más que `TIMEOUT_VIDEO_MS`, el plan B es el modo background (ver docs/08).
 */

import { ErrorGemini, limpiar } from '../productor/gemini.ts'
import type { UsoGemini } from '../productor/precios.ts'
import type { ResolucionVideo } from './precios.ts'

type Fetch = typeof fetch

const HOST_GOOGLE = 'generativelanguage.googleapis.com'
const BASE = `https://${HOST_GOOGLE}/v1beta`
const URL_INTERACCIONES = `${BASE}/interactions`

/** Cuánto se espera la respuesta de Gemini con el clip. Tiene que entrar en el maxDuration de la ruta (ver confirmar). */
export const TIMEOUT_VIDEO_MS = 230_000
/** Cuánto se espera a que el archivo del clip quede ACTIVE y cada cuánto se pregunta. */
export const ESPERA_ARCHIVO_MAX_MS = 60_000
export const ESPERA_ARCHIVO_CADA_MS = 3_000
/**
 * Cuánto puede durar TODO el pedido (generar + esperar el archivo + bajarlo). La ruta que lo corre tiene maxDuration 300 s y antes
 * de llamar ya gastó unos segundos: lo que pasa de acá se corta y se registra como timeout.
 */
export const PRESUPUESTO_VIDEO_MS = 270_000
/** Cuánto se espera la descarga del clip ya listo. */
export const TIMEOUT_DESCARGA_MS = 60_000
const MAX_BYTES_VIDEO = 50 * 1024 * 1024

export type PedidoVideo = {
  readonly apiKey: string
  readonly modelo: string
  readonly prompt: string
  /** La foto real de la moto. */
  readonly foto: { readonly bytes: Uint8Array; readonly mimeType: 'image/jpeg' | 'image/png' | 'image/webp' }
  readonly duracionS: number
  readonly resolucion: ResolucionVideo
  readonly timeoutMs?: number
  /** Tope de todo el pedido; por defecto PRESUPUESTO_VIDEO_MS. */
  readonly presupuestoMs?: number
}

export type ResultadoVideo =
  | { readonly bytes: Uint8Array; readonly mimeType: 'video/mp4'; readonly usage: UsoGemini | null; readonly interaccionId: string | null }
  | { readonly sinVideo: string; readonly usage: UsoGemini | null }

export type DepsVideo = {
  readonly f: Fetch
  /** Pausa entre consultas del archivo. Inyectable para los tests. */
  readonly esperar?: (ms: number) => Promise<void>
  readonly ahora?: () => number
}

type Bloque = { type?: string; data?: string; uri?: string; mime_type?: string }
type Respuesta = {
  id?: string
  status?: string
  steps?: { type?: string; content?: Bloque[] }[]
  errors?: { message?: string }[]
  usage?: UsoGemini
}

const esperaReal = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

function ultimoVideo(r: Respuesta): Bloque | undefined {
  let ultimo: Bloque | undefined
  for (const paso of r.steps ?? []) {
    if (paso.type === 'thought') continue
    for (const b of paso.content ?? []) if (b.type === 'video' && (typeof b.data === 'string' || typeof b.uri === 'string')) ultimo = b
  }
  return ultimo
}

const esTimeout = (e: unknown) => {
  const nombre = (e as { name?: string } | null)?.name
  return nombre === 'TimeoutError' || nombre === 'AbortError'
}

/** El id del archivo de una uri de descarga de Google, o null si no es una uri de Google. */
export function idDeArchivo(uri: string): string | null {
  let u: URL
  try {
    u = new URL(uri)
  } catch {
    return null
  }
  if (u.protocol !== 'https:' || u.hostname !== HOST_GOOGLE) return null
  const m = u.pathname.match(/^\/v1beta\/files\/([A-Za-z0-9_-]+)(?::download)?$/)
  return m ? m[1]! : null
}

export async function pedirVideo(p: PedidoVideo, deps: DepsVideo): Promise<ResultadoVideo> {
  const { f } = deps
  const esperar = deps.esperar ?? esperaReal
  const ahora = deps.ahora ?? Date.now
  const fotoBase64 = Buffer.from(p.foto.bytes).toString('base64')
  const limp = (t: string) => limpiar(t, p.apiKey, fotoBase64)
  const cabeceras = { 'x-goog-api-key': p.apiKey }
  const limiteTotal = ahora() + (p.presupuestoMs ?? PRESUPUESTO_VIDEO_MS)

  const cuerpo = {
    model: p.modelo,
    input: [
      { type: 'text', text: p.prompt },
      { type: 'image', mime_type: p.foto.mimeType, data: fotoBase64 },
    ],
    response_format: { type: 'video', aspect_ratio: '9:16', resolution: p.resolucion, duration: `${p.duracionS}s`, delivery: 'uri' },
    store: true,
  }

  let texto: string
  let ok: boolean
  let status: number
  try {
    const respuesta = await f(URL_INTERACCIONES, {
      method: 'POST',
      headers: { ...cabeceras, 'content-type': 'application/json' },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(Math.min(p.timeoutMs ?? TIMEOUT_VIDEO_MS, Math.max(1, limiteTotal - ahora()))),
    })
    ok = respuesta.ok
    status = respuesta.status
    texto = await respuesta.text()
  } catch (e) {
    if (esTimeout(e)) throw new ErrorGemini(504, 'Gemini tardó demasiado.')
    // El mensaje original no se propaga: podría arrastrar detalles de la request.
    throw new ErrorGemini(502, 'No se pudo conectar con Gemini.')
  }

  if (!ok) {
    let mensaje = texto
    try {
      mensaje = (JSON.parse(texto) as { error?: { message?: string } }).error?.message ?? texto
    } catch {}
    throw new ErrorGemini(status, `Gemini ${status}: ${limp(mensaje)}`)
  }

  let r: Respuesta
  try {
    r = JSON.parse(texto) as Respuesta
  } catch {
    throw new ErrorGemini(502, 'Gemini devolvió una respuesta ilegible.')
  }
  const usage = r.usage ?? null
  const interaccionId = typeof r.id === 'string' && r.id ? r.id.slice(0, 200) : null

  const bloque = ultimoVideo(r)
  if (!bloque) {
    // Un bloqueo de seguridad no está documentado: se trata como "sin video".
    return { sinVideo: limp(r.errors?.[0]?.message || 'Gemini no devolvió un video (posible bloqueo de seguridad).'), usage }
  }
  const mimeType = bloque.mime_type ?? 'video/mp4'
  if (mimeType !== 'video/mp4') return { sinVideo: `Formato de video no admitido: ${limp(mimeType)}`, usage }

  let bytes: Uint8Array
  if (typeof bloque.data === 'string') {
    bytes = new Uint8Array(Buffer.from(bloque.data, 'base64'))
  } else {
    bytes = await bajarArchivo(bloque.uri!, cabeceras, f, esperar, ahora, limp, limiteTotal)
  }
  if (bytes.length === 0) return { sinVideo: 'Gemini devolvió un video vacío.', usage }
  if (bytes.length > MAX_BYTES_VIDEO) return { sinVideo: 'El video supera los 50 MB.', usage }
  return { bytes, mimeType: 'video/mp4', usage, interaccionId }
}

async function bajarArchivo(
  uri: string,
  cabeceras: Record<string, string>,
  f: Fetch,
  esperar: (ms: number) => Promise<void>,
  ahora: () => number,
  limp: (t: string) => string,
  limiteTotal: number,
): Promise<Uint8Array> {
  const id = idDeArchivo(uri)
  // La clave solo se le manda a Google: una uri de otro host se descarta.
  if (id === null) throw new ErrorGemini(502, 'Gemini devolvió una dirección de video que no es de Google.')

  const limite = Math.min(ahora() + ESPERA_ARCHIVO_MAX_MS, limiteTotal)
  for (;;) {
    let estado: string | undefined
    try {
      const r = await f(`${BASE}/files/${id}`, { headers: cabeceras, signal: AbortSignal.timeout(ESPERA_ARCHIVO_MAX_MS) })
      if (!r.ok) throw new ErrorGemini(r.status, `Gemini ${r.status}: ${limp(await r.text())}`)
      estado = ((await r.json()) as { state?: string }).state
    } catch (e) {
      if (e instanceof ErrorGemini) throw e
      if (esTimeout(e)) throw new ErrorGemini(504, 'Gemini tardó demasiado.')
      throw new ErrorGemini(502, 'No se pudo conectar con Gemini.')
    }
    if (estado === 'ACTIVE') break
    if (estado === 'FAILED') throw new ErrorGemini(502, 'Gemini no pudo procesar el video.')
    if (ahora() >= limite) throw new ErrorGemini(504, 'El video no estuvo listo a tiempo.')
    await esperar(ESPERA_ARCHIVO_CADA_MS)
  }

  try {
    const r = await f(`${BASE}/files/${id}:download?alt=media`, { headers: cabeceras, signal: AbortSignal.timeout(Math.min(TIMEOUT_DESCARGA_MS, Math.max(1, limiteTotal - ahora()))) })
    if (!r.ok) throw new ErrorGemini(r.status, `Gemini ${r.status}: ${limp(await r.text())}`)
    return new Uint8Array(await r.arrayBuffer())
  } catch (e) {
    if (e instanceof ErrorGemini) throw e
    if (esTimeout(e)) throw new ErrorGemini(504, 'Gemini tardó demasiado.')
    throw new ErrorGemini(502, 'No se pudo conectar con Gemini.')
  }
}
