/**
 * Puerta de los Reels: sesión, configuración, tope mensual y rol.
 *
 * Todo lo que puede gastar plata (estimar y confirmar un reel) pasa por `autorizarVideo` ANTES de tocar Gemini. Sin
 * GEMINI_API_KEY o sin PRESUPUESTO_MENSUAL_USD válido los reels están apagados (503). Ningún mensaje lleva la clave.
 * `autorizarLector` es para mirar: cualquier miembro, también el lector.
 */

import { HEADER_USUARIO } from '../auth/acceso.ts'
import { autorizarMiembro, type Miembro } from '../agentes/autorizar.ts'
import { error } from '../agentes/http.ts'
import { ORGANIZACION_PILOTO_ID } from '../organizacion.ts'
import { leerTope } from '../productor/autorizar.ts'
import { ErrorSupabase, seleccionar } from '../supabase/rest.ts'
import { MOTOR_VIDEO_POR_DEFECTO, tienePrecioVideo } from './precios.ts'

type Entorno = Record<string, string | undefined>
type Fetch = typeof fetch

export type ContextoVideo = Miembro & {
  readonly apiKey: string
  readonly topeUsd: number
  readonly motor: string
}

export async function autorizarVideo(request: Request, entorno: Entorno, accion: string, f: Fetch): Promise<ContextoVideo | Response> {
  if (!request.headers.get(HEADER_USUARIO)) return error('Iniciá sesión.', 401)

  if (!entorno.NEXT_PUBLIC_SUPABASE_URL?.trim() || !entorno.SUPABASE_SECRET_KEY?.trim()) {
    return error('Faltan las variables de Supabase.', 500)
  }
  const apiKey = entorno.GEMINI_API_KEY?.trim()
  if (!apiKey) return error('Hacer reels está apagado: falta GEMINI_API_KEY.', 503)
  const topeUsd = leerTope(entorno.PRESUPUESTO_MENSUAL_USD)
  if (topeUsd === null) return error('Hacer reels está apagado: falta PRESUPUESTO_MENSUAL_USD.', 503)

  // Un motor sin precio no se usa: no se gasta lo que no se puede calcular.
  const motor = entorno.MODELO_VIDEO?.trim() || MOTOR_VIDEO_POR_DEFECTO
  if (!tienePrecioVideo(motor)) return error(`El motor de video "${motor}" no tiene precio cargado: no se puede calcular el costo.`, 500)

  const miembro = await autorizarMiembro(request, entorno, accion, f)
  if (miembro instanceof Response) return miembro
  return { ...miembro, apiKey, topeUsd, motor }
}

/** Cualquier miembro de la organización (también el lector): sirve para mirar, nunca para gastar. */
export async function autorizarLector(request: Request, entorno: Entorno, f: Fetch): Promise<Miembro | Response> {
  const usuarioId = request.headers.get(HEADER_USUARIO)
  if (!usuarioId) return error('Iniciá sesión.', 401)
  const url = entorno.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const secretKey = entorno.SUPABASE_SECRET_KEY?.trim()
  if (!url || !secretKey) return error('Faltan las variables de Supabase.', 500)
  const supabase = { url, secretKey }
  try {
    const [m] = await seleccionar<{ rol: string }>(
      supabase,
      'miembros',
      { select: 'rol', organizacion_id: `eq.${ORGANIZACION_PILOTO_ID}`, usuario_id: `eq.${usuarioId}` },
      f,
    )
    if (!m) return error('Tu usuario no pertenece a esta organización.', 403)
    return { usuarioId, supabase, rol: m.rol }
  } catch (e) {
    console.error('videos: no se pudo verificar el acceso', e instanceof ErrorSupabase ? e.message : 'error interno')
    return error('No se pudo verificar tu acceso. Probá de nuevo en un momento.', 500)
  }
}
