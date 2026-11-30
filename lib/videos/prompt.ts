/**
 * El prompt del video: lo único de texto que se le manda a Gemini además de la foto. Es FIJO por estilo: la
 * promoción (precio, modelo, marca, textos) no entra jamás. El precio y el logo los pone el servidor en la placa
 * de cierre; la IA solo mueve la moto. Sin negative prompt en esta API: las prohibiciones van escritas acá.
 */

import { ESTILOS_VIDEO, estiloValido, type EstiloVideo } from './estilos.ts'

const FIJO_ANTES =
  'Animate the exact motorcycle from the reference photo. The motorcycle must stay IDENTICAL to the photo: ' +
  'same make and model, shape, proportions, color, paint, decals, wheels, exhaust and every detail. ' +
  'Do not redesign, restyle or replace it.'

const FIJO_DESPUES =
  'Single continuous shot, no cuts, smooth cinematic camera, realistic lighting and reflections, ' +
  'vertical 9:16 framing with the whole motorcycle visible. No rider, no people, no hands. ' +
  'Absolutely no text, letters, numbers, prices, logos, brand names, watermarks, signs, captions or license plate characters anywhere in the video. ' +
  'No other vehicles.'

export function promptVideo(estilo: EstiloVideo): string {
  if (!estiloValido(estilo)) throw new Error(`Estilo de video inválido: ${String(estilo)}`)
  return `${FIJO_ANTES} ${ESTILOS_VIDEO[estilo].movimiento}. ${FIJO_DESPUES}`
}
