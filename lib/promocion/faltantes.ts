/**
 * Qué le falta a cada paso para poder seguir. Funciones puras: la pantalla muestra la lista debajo del botón
 * deshabilitado, así nadie se queda mirando un botón apagado sin saber por qué.
 */

const montoValido = (monto: string) => /^\d+$/.test(monto) && Number(monto) > 0
const modeloValido = (modelo: string) => modelo.trim().length >= 2

/** Paso 1 (una moto): marca, modelo (2 letras o más), precio entero mayor que cero y foto. El lugar, el formato y la promo tienen valor por defecto. */
export function faltantesDatos(d: { marcaElegida: boolean; modelo: string; monto: string; fotoElegida: boolean }): string[] {
  const f: string[] = []
  if (!d.marcaElegida) f.push('la marca')
  if (!modeloValido(d.modelo)) f.push('el modelo')
  if (!montoValido(d.monto)) f.push('el precio')
  if (!d.fotoElegida) f.push('la foto')
  return f
}

type MotoDeLote = { modelo: string; monto: string; fotoLista: boolean }

/** Una moto de un lote o de una placa de varias: foto, modelo y precio. `n` es el número que ve la persona (1, 2…). */
export function faltantesMoto(n: number, m: MotoDeLote): string[] {
  const f: string[] = []
  if (!m.fotoLista) f.push(`la foto de la moto ${n}`)
  if (!modeloValido(m.modelo)) f.push(`el modelo de la moto ${n}`)
  if (!montoValido(m.monto)) f.push(`el precio de la moto ${n}`)
  return f
}

/** Paso 1 de la placa de varias motos: la marca (una para toda la placa) y lo de cada moto. */
export function faltantesVarias(d: { marcaElegida: boolean; motos: readonly MotoDeLote[] }): string[] {
  return [...(d.marcaElegida ? [] : ['la marca']), ...d.motos.flatMap((m, i) => faltantesMoto(i + 1, m))]
}

/** Paso 3, texto escrito a mano: solo el titular y el texto del posteo son obligatorios. */
export function faltantesTextoManual(c: { titular: string; copy: string }): string[] {
  const f: string[] = []
  if (c.titular.trim() === '') f.push('el titular')
  if (c.copy.trim() === '') f.push('el texto del posteo')
  return f
}

/** La frase que va debajo del botón apagado. Vacía si no falta nada. */
export function motivoFalta(faltas: readonly string[]): string {
  return faltas.length === 0 ? '' : `Para seguir falta: ${faltas.join(', ')}.`
}
