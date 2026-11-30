import { describe, expect, it } from 'vitest'
import { faltantesDatos, faltantesMoto, faltantesTextoManual, faltantesVarias, motivoFalta } from './faltantes'

const completo = { marcaElegida: true, modelo: 'TRK 502', monto: '4500000', fotoElegida: true }

describe('faltantesDatos (paso 1)', () => {
  it('no falta nada con marca, modelo, precio y foto', () => {
    expect(faltantesDatos(completo)).toEqual([])
  })
  it('lista todo lo que falta, en el orden de la pantalla', () => {
    expect(faltantesDatos({ marcaElegida: false, modelo: '', monto: '', fotoElegida: false })).toEqual(['la marca', 'el modelo', 'el precio', 'la foto'])
  })
  it('el modelo necesita al menos 2 letras', () => {
    expect(faltantesDatos({ ...completo, modelo: ' A ' })).toEqual(['el modelo'])
  })
  it('el precio es un entero mayor que cero, sin puntos', () => {
    expect(faltantesDatos({ ...completo, monto: '0' })).toEqual(['el precio'])
    expect(faltantesDatos({ ...completo, monto: '4.500.000' })).toEqual(['el precio'])
  })
})

describe('faltantesMoto y faltantesVarias', () => {
  it('cada moto pide foto, modelo y precio', () => {
    expect(faltantesMoto(2, { modelo: '', monto: '', fotoLista: false })).toEqual(['la foto de la moto 2', 'el modelo de la moto 2', 'el precio de la moto 2'])
    expect(faltantesMoto(1, { modelo: 'XR', monto: '10', fotoLista: true })).toEqual([])
  })
  it('la placa suma la marca y las faltas de cada moto', () => {
    const ok = { modelo: 'XR', monto: '10', fotoLista: true }
    expect(faltantesVarias({ marcaElegida: false, motos: [ok, { ...ok, monto: '' }] })).toEqual(['la marca', 'el precio de la moto 2'])
  })
})

describe('faltantesTextoManual (paso 3)', () => {
  it('titular y texto del posteo son obligatorios', () => {
    expect(faltantesTextoManual({ titular: ' ', copy: '' })).toEqual(['el titular', 'el texto del posteo'])
    expect(faltantesTextoManual({ titular: 'a', copy: 'b' })).toEqual([])
  })
})

describe('motivoFalta', () => {
  it('es vacío si no falta nada', () => {
    expect(motivoFalta([])).toBe('')
  })
  it('arma la frase', () => {
    expect(motivoFalta(['la marca'])).toBe('Para seguir falta: la marca.')
    expect(motivoFalta(['la marca', 'el modelo'])).toBe('Para seguir falta: la marca, el modelo.')
  })
})
