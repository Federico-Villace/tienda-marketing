/** Lo que necesitan las pantallas de /reels del entorno y de la sesión (solo servidor). */

import { leerRol, puedeEditar } from '../agentes/pantalla.ts'
import { leerTope } from '../productor/autorizar.ts'
import { rpc, type Supabase } from '../supabase/rest.ts'
import { ORGANIZACION_PILOTO_ID } from '../organizacion.ts'
import { DURACIONES_VIDEO_S, estimarVideo, MOTOR_VIDEO_POR_DEFECTO, tienePrecioVideo } from './precios.ts'
import { MINUTOS_REEL_CORTADO } from './tipos.ts'

type Entorno = Record<string, string | undefined>

export type ContextoReels =
  | {
      tipo: 'ok'
      supabase: Supabase
      rol: string | null
      puedeEditar: boolean
      /** El motivo en castellano si los reels están apagados (sin clave, sin tope o sin precio); null si se puede. */
      apagado: string | null
      topeUsd: number | null
      motor: string
      /** Cuánto cuesta (estimado) cada duración que se ofrece: lo que muestran las dos opciones grandes. */
      precios: Record<number, number>
    }
  | { tipo: 'error'; mensaje: string }

export async function leerContextoReels(entorno: Entorno, usuarioId: string | null, f: typeof fetch): Promise<ContextoReels> {
  const url = entorno.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const secretKey = entorno.SUPABASE_SECRET_KEY?.trim()
  if (!url || !secretKey) return { tipo: 'error', mensaje: 'Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SECRET_KEY.' }
  const supabase = { url, secretKey }
  try {
    const rol = await leerRol(supabase, usuarioId, f)
    const topeUsd = leerTope(entorno.PRESUPUESTO_MENSUAL_USD)
    const motor = entorno.MODELO_VIDEO?.trim() || MOTOR_VIDEO_POR_DEFECTO
    const conPrecio = tienePrecioVideo(motor)
    const apagado = !entorno.GEMINI_API_KEY?.trim()
      ? 'Hacer reels está apagado: falta la clave de Gemini. Avisale a quien administra el sistema.'
      : topeUsd === null
        ? 'Hacer reels está apagado: falta definir el tope de gasto mensual. Avisale a quien administra el sistema.'
        : !conPrecio
          ? 'Hacer reels está apagado: el modelo de video no tiene precio cargado. Avisale a quien administra el sistema.'
          : null
    return {
      tipo: 'ok',
      supabase,
      rol,
      puedeEditar: puedeEditar(rol),
      apagado,
      topeUsd,
      motor,
      precios: Object.fromEntries(DURACIONES_VIDEO_S.map((d) => [d, conPrecio ? estimarVideo(motor, d) : 0])),
    }
  } catch (e) {
    return { tipo: 'error', mensaje: e instanceof Error ? e.message : String(e) }
  }
}

/** Pasa a 'fallido' los reels que se cortaron a mitad (la función murió). Sin cron: lo llaman las lecturas. Nunca tira. */
export async function vencerCortados(s: Supabase, f: typeof fetch): Promise<void> {
  try {
    await rpc(s, 'vencer_videos', { p_org: ORGANIZACION_PILOTO_ID, p_minutos: MINUTOS_REEL_CORTADO }, f)
  } catch (e) {
    console.error('videos: no se pudieron vencer los cortados', e instanceof Error ? e.message : 'error interno')
  }
}
