/**
 * El paso 4 partido en partes cortas (ADR-042): Diseño → Textos → Imagen → Revisar. El orden importa: en la copia fiel la IA escribe los
 * textos AL generar, así que primero se eligen el diseño y los textos y recién después se pide la imagen. Funciones puras: qué partes tiene
 * cada tipo de placa, qué le falta a cada una y por cuál se arranca.
 */

export const PARTES = ['diseno', 'textos', 'imagen', 'revisar'] as const
export type Parte = (typeof PARTES)[number]

export const NOMBRES_PARTES: Record<Parte, string> = { diseno: 'Diseño', textos: 'Textos', imagen: 'Imagen', revisar: 'Revisar' }

/** `grilla`: la placa de varias motos armada con las fotos (sin IA, sin imagen que generar). */
export type TipoPlaca = 'clasica' | 'diseno' | 'copia' | 'grilla'

export type EntradaPartes = {
  tipo: TipoPlaca
  hayPlantilla: boolean
  /** La línea extra lleva emojis: no se dibujan en la imagen y no se puede seguir. */
  lineaConEmoji: boolean
  /** Hay una imagen elegida para la placa. */
  hayImagen: boolean
  /** Copia fiel: la imagen elegida tiene los textos revisados y vigentes. En los otros tipos no cuenta. */
  imagenUsable: boolean
}

export function partesDe(tipo: TipoPlaca): readonly Parte[] {
  return tipo === 'grilla' ? PARTES.filter((p) => p !== 'imagen') : PARTES
}

/** Lo que falta en cada parte, dicho como acción ("elegir un diseño"). Revisar nunca traba: lo que se pide ahí lo dice la propia pantalla. */
export function faltasDePartes(e: EntradaPartes): Record<Parte, string[]> {
  const imagen: string[] = []
  if (e.tipo !== 'grilla') {
    if (!e.hayImagen) imagen.push('elegir una imagen')
    else if (e.tipo === 'copia' && !e.imagenUsable) imagen.push('una imagen con los textos revisados')
  }
  return {
    diseno: e.hayPlantilla ? [] : ['elegir un diseño'],
    textos: e.lineaConEmoji ? ['sacar los emojis de la línea extra'] : [],
    imagen,
    revisar: [],
  }
}

/** La parte con la que se abre el paso: la que pide la URL si existe en este tipo; si no, la primera con algo faltante, y si no falta nada, Revisar. */
export function parteInicial({ pedida, partes, faltas }: { pedida: string | null; partes: readonly Parte[]; faltas: Record<Parte, string[]> }): Parte {
  const valida = partes.find((p) => p === pedida)
  if (valida) return valida
  return partes.find((p) => faltas[p].length > 0) ?? 'revisar'
}

export const siguienteParte = (partes: readonly Parte[], actual: Parte): Parte | null => partes[partes.indexOf(actual) + 1] ?? null
export const anteriorParte = (partes: readonly Parte[], actual: Parte): Parte | null => (partes.indexOf(actual) > 0 ? partes[partes.indexOf(actual) - 1]! : null)
