export const ESTADOS_VIDEO = ['pendiente', 'generando', 'armando', 'listo', 'fallido'] as const
export type EstadoVideo = (typeof ESTADOS_VIDEO)[number]

/** El reel todavía está en marcha: la pantalla pregunta cada tanto cómo va. */
export const enCurso = (e: EstadoVideo): boolean => e === 'generando' || e === 'armando'
