/**
 * Precios oficiales del video (Reels), en US$.
 *
 * Única fuente de verdad del costo de un reel. Un motor que no figura NO se usa: es mejor un error que un
 * costo de 0 mentiroso (regla #3). El estimado lleva un margen y se muestra ANTES de gastar; el costo real
 * se calcula después con el `usage` que devuelve Gemini.
 */

import type { UsoGemini } from '../productor/precios.ts'

export const FUENTE_PRECIOS_VIDEO = {
  url: 'https://aistudio.google.com/docs/pricing',
  verificado: '2026-11-30',
} as const

/** Duraciones del clip que se ofrecen en pantalla (segundos). La primera de la lista de abajo es la de por defecto. */
export const DURACIONES_VIDEO_S = [8, 15] as const
export type DuracionVideoS = (typeof DURACIONES_VIDEO_S)[number]
export const DURACION_VIDEO_POR_DEFECTO_S: DuracionVideoS = 8
/** Por ahora solo 720p (1080p cuesta 50% más); queda como constante para abrirlo después. */
export const RESOLUCION_VIDEO = '720p'
export type ResolucionVideo = typeof RESOLUCION_VIDEO

export const duracionValida = (x: unknown): x is DuracionVideoS => (DURACIONES_VIDEO_S as readonly unknown[]).includes(x)

export type PrecioVideo = {
  readonly nombre: string
  /** US$ por 1M de tokens de entrada (texto, imagen). */
  readonly entrada: number
  /** US$ por 1M de tokens de salida de texto y de pensamiento. */
  readonly salidaTexto: number
  /** US$ por 1M de tokens de salida de video. */
  readonly salidaVideo: number
  /** Tokens de video por segundo generado, por resolución. */
  readonly tokensPorSegundo: Readonly<Record<ResolucionVideo, number>>
  /** Tokens de entrada que suma la foto de la moto (SUPUESTO conservador; se compara con usage en producción). */
  readonly tokensFotoEntrada: number
  /** Tokens de pensamiento que se presupuestan en el tope. */
  readonly topePensamiento: number
}

export const PRECIOS_VIDEO: Readonly<Record<string, PrecioVideo>> = {
  'gemini-omni-1.2-flash': {
    nombre: 'Gemini Omni 1.2 Flash',
    entrada: 1.5,
    salidaTexto: 9,
    salidaVideo: 12,
    tokensPorSegundo: { '720p': 5792 },
    tokensFotoEntrada: 1120,
    topePensamiento: 2000,
  },
}

export const MOTOR_VIDEO_POR_DEFECTO = 'gemini-omni-1.2-flash'
/** Tokens de entrada de texto que se presupuestan por pedido (prompt + reglas). */
export const TOKENS_PROMPT_TOPE = 1500
/** El estimado que se muestra y se compara con el tope mensual lleva +20%. */
export const MARGEN_VIDEO = 1.2

export const tienePrecioVideo = (motor: string): boolean => Object.hasOwn(PRECIOS_VIDEO, motor)

const redondear = (n: number): number => Math.round(n * 1e6) / 1e6

function exigir(motor: string): PrecioVideo {
  if (!tienePrecioVideo(motor)) throw new Error(`Sin precio para el motor de video "${motor}": no se puede calcular el costo.`)
  return PRECIOS_VIDEO[motor]!
}

/** Lo que se muestra en "Confirmar US$ X" y se guarda como costo estimado. Depende de la duración elegida. */
export function estimarVideo(motor: string, duracionS: number, resolucion: ResolucionVideo = RESOLUCION_VIDEO): number {
  const p = exigir(motor)
  if (!duracionValida(duracionS)) throw new Error(`Duración no ofrecida: ${duracionS} s.`)
  const tokensVideo = duracionS * p.tokensPorSegundo[resolucion]
  const tokensEntrada = TOKENS_PROMPT_TOPE + p.tokensFotoEntrada
  const base = (tokensVideo * p.salidaVideo + tokensEntrada * p.entrada + p.topePensamiento * p.salidaTexto) / 1e6
  return redondear(base * MARGEN_VIDEO)
}

export type CostoDeUsoVideo = {
  readonly usd: number
  readonly fuente: 'usage' | 'tarifa' | 'sin_cargo'
}

const n = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : 0)

/** Siempre devuelve un número: el costo real nunca queda null. */
export function costoDeUsoVideo(
  motor: string,
  uso: UsoGemini | null | undefined,
  duracionS: number,
  huboVideo: boolean,
  resolucion: ResolucionVideo = RESOLUCION_VIDEO,
): CostoDeUsoVideo {
  const p = exigir(motor)
  if (!uso) {
    return huboVideo
      ? { usd: redondear((duracionS * p.tokensPorSegundo[resolucion] * p.salidaVideo) / 1e6), fuente: 'tarifa' }
      : { usd: 0, fuente: 'sin_cargo' }
  }
  const entrada = n(uso.total_input_tokens)
  const video = (uso.output_tokens_by_modality ?? [])
    .filter((m) => String(m.modality ?? '').toLowerCase() === 'video')
    .reduce((t, m) => t + n(m.tokens), 0)
  const texto = Math.max(0, n(uso.total_output_tokens) - video)
  const pensamiento = n(uso.total_thought_tokens)
  const usd = redondear((entrada * p.entrada + video * p.salidaVideo + (texto + pensamiento) * p.salidaTexto) / 1e6)
  return { usd, fuente: 'usage' }
}
