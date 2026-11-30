/** Los cuatro movimientos que se ofrecen para un reel. La etiqueta y la frase son lo que ve Julián; el movimiento va al prompt. */

export const ESTILOS_VIDEO_IDS = ['giro', 'estudio', 'ruta', 'ciudad'] as const
export type EstiloVideo = (typeof ESTILOS_VIDEO_IDS)[number]

export type DatosEstilo = {
  readonly etiqueta: string
  /** Una frase corta para la tarjeta. */
  readonly frase: string
  /** Qué hace la cámara y dónde está la moto (en inglés: así adhiere mejor el modelo). */
  readonly movimiento: string
}

export const ESTILOS_VIDEO: Readonly<Record<EstiloVideo, DatosEstilo>> = {
  giro: {
    etiqueta: 'Giro 360°',
    frase: 'La cámara da toda la vuelta a la moto, sobre fondo oscuro de estudio.',
    movimiento: 'Slow 360-degree orbit around the parked motorcycle on a seamless dark studio floor',
  },
  estudio: {
    etiqueta: 'Estudio con luces',
    frase: 'Luces que recorren la carrocería mientras la cámara se acerca despacio.',
    movimiento: 'Parked in a dark studio while soft light sweeps slowly across the bodywork, gentle camera push-in',
  },
  ruta: {
    etiqueta: 'Ruta al atardecer',
    frase: 'La moto sobre una ruta vacía, con la luz dorada del atardecer.',
    movimiento: 'Parked on the side of an empty scenic road at golden hour, slow dolly-in from the front three-quarter view',
  },
  ciudad: {
    etiqueta: 'Ciudad de noche',
    frase: 'Calle mojada de noche, con luces de neón desenfocadas.',
    movimiento: 'Parked on a wet city street at night with blurred neon bokeh, slow lateral tracking shot',
  },
}

export const estiloValido = (x: unknown): x is EstiloVideo => typeof x === 'string' && (ESTILOS_VIDEO_IDS as readonly string[]).includes(x)
