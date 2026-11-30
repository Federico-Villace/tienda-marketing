import { describe, it, expect } from 'vitest'
import {
  DURACIONES_VIDEO_S,
  DURACION_VIDEO_POR_DEFECTO_S,
  FUENTE_PRECIOS_VIDEO,
  MARGEN_VIDEO,
  MOTOR_VIDEO_POR_DEFECTO,
  PRECIOS_VIDEO,
  RESOLUCION_VIDEO,
  costoDeUsoVideo,
  duracionValida,
  estimarVideo,
  tienePrecioVideo,
} from './precios'

describe('precios de video', () => {
  it('expone la fuente oficial, el modelo por defecto y 720p como única resolución', () => {
    expect(FUENTE_PRECIOS_VIDEO.url).toBe('https://aistudio.google.com/docs/pricing')
    expect(FUENTE_PRECIOS_VIDEO.verificado).toBe('2026-11-30')
    expect(MOTOR_VIDEO_POR_DEFECTO).toBe('gemini-omni-1.2-flash')
    expect(RESOLUCION_VIDEO).toBe('720p')
    expect(PRECIOS_VIDEO[MOTOR_VIDEO_POR_DEFECTO]!.salidaVideo).toBe(12)
    expect(MARGEN_VIDEO).toBe(1.2)
  })

  it('las duraciones elegibles son 8 y 15 s, con 8 por defecto', () => {
    expect(DURACIONES_VIDEO_S).toEqual([8, 15])
    expect(DURACION_VIDEO_POR_DEFECTO_S).toBe(8)
    expect(duracionValida(8)).toBe(true)
    expect(duracionValida(15)).toBe(true)
    expect(duracionValida(10)).toBe(false)
    expect(duracionValida('8')).toBe(false)
  })

  it('tienePrecioVideo no acepta motores sin precio', () => {
    expect(tienePrecioVideo('gemini-omni-1.2-flash')).toBe(true)
    expect(tienePrecioVideo('veo-3.1-generate-preview')).toBe(false)
    expect(tienePrecioVideo('toString')).toBe(false)
  })
})

describe('estimarVideo', () => {
  it('8 s en 720p = US$ 0,693554 (video + entrada + pensamiento, con 20% de margen)', () => {
    // ((8*5792*12) + (1500+1120)*1,5 + 2000*9) / 1e6 * 1,2
    expect(estimarVideo('gemini-omni-1.2-flash', 8)).toBe(0.693554)
  })

  it('15 s cuesta más que 8 s: el estimado depende de la duración', () => {
    const e8 = estimarVideo('gemini-omni-1.2-flash', 8)
    const e15 = estimarVideo('gemini-omni-1.2-flash', 15)
    // ((15*5792*12) + 3930 + 18000) / 1e6 * 1,2
    expect(e15).toBe(1.277388)
    expect(e15).toBeGreaterThan(e8)
  })

  it('un motor sin precio tira error', () => {
    expect(() => estimarVideo('veo-3.1-generate-preview', 8)).toThrow(/sin precio/i)
  })

  it('una duración que no se ofrece tira error', () => {
    expect(() => estimarVideo('gemini-omni-1.2-flash', 10)).toThrow(/duraci/i)
  })
})

describe('costoDeUsoVideo', () => {
  const motor = 'gemini-omni-1.2-flash'

  it('con usage: tokens de video x 12 + entrada x 1,5 + (texto + pensamiento) x 9', () => {
    const c = costoDeUsoVideo(
      motor,
      {
        total_input_tokens: 2000,
        total_output_tokens: 46836,
        total_thought_tokens: 300,
        output_tokens_by_modality: [{ modality: 'VIDEO', tokens: 46336 }],
      },
      8,
      true,
    )
    // 46336*12 + 2000*1,5 + (500+300)*9 = 556032 + 3000 + 7200
    expect(c.fuente).toBe('usage')
    expect(c.usd).toBe(0.566232)
  })

  it('con video y sin usage cobra la tarifa por segundo', () => {
    const c = costoDeUsoVideo(motor, null, 8, true)
    expect(c.fuente).toBe('tarifa')
    expect(c.usd).toBe(0.556032)
  })

  it('sin video y sin usage no cobra', () => {
    const c = costoDeUsoVideo(motor, undefined, 8, false)
    expect(c).toMatchObject({ usd: 0, fuente: 'sin_cargo' })
  })

  it('con usage pero sin tokens de video (bloqueo) cobra solo lo que informa', () => {
    const c = costoDeUsoVideo(motor, { total_input_tokens: 1000, total_output_tokens: 0 }, 8, false)
    expect(c.usd).toBe(0.0015)
  })

  it('un motor sin precio tira error', () => {
    expect(() => costoDeUsoVideo('otro', null, 8, true)).toThrow(/sin precio/i)
  })
})
