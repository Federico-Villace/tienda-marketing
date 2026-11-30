import type { EstiloVideo } from './estilos.ts'

export const ESTADOS_VIDEO = ['pendiente', 'generando', 'armando', 'listo', 'fallido'] as const
export type EstadoVideo = (typeof ESTADOS_VIDEO)[number]

/** El reel todavía está en marcha: la pantalla pregunta cada tanto cómo va. */
export const enCurso = (e: EstadoVideo): boolean => e === 'generando' || e === 'armando'

/** La fila de `videos` tal como la devuelve PostgREST. */
export type FilaVideo = {
  id: string
  organizacion_id: string
  promocion_id: string
  aprobacion_version: number
  generacion_id: string
  foto_id: string
  estilo: EstiloVideo
  duracion_s: number
  resolucion: string
  estado: EstadoVideo
  interaccion_id: string | null
  clip_ruta: string | null
  cierre_ruta: string | null
  cierre_hash: string | null
  video_ruta: string | null
  error: string | null
  aprobado: boolean
  iniciado_en: string | null
  terminado_en: string | null
  creado_en: string
}

export const COLUMNAS_VIDEO =
  'id,organizacion_id,promocion_id,aprobacion_version,generacion_id,foto_id,estilo,duracion_s,resolucion,estado,interaccion_id,clip_ruta,cierre_ruta,cierre_hash,video_ruta,error,aprobado,iniciado_en,terminado_en,creado_en'

/** Pasado este tiempo en 'generando' o 'armando' el reel se da por cortado (ver vencer_videos). Más que el maxDuration de la ruta. */
export const MINUTOS_REEL_CORTADO = 6
