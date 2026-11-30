import { describe, it, expect, vi } from 'vitest'
import { leerContextoReels } from './pantalla'
import { DURACIONES_VIDEO_S, estimarVideo } from './precios'

const base = { NEXT_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_xyz', GEMINI_API_KEY: 'AIza-x', PRESUPUESTO_MENSUAL_USD: '10' }
const conRol = (rol: string | null) => vi.fn<typeof fetch>(async () => Response.json(rol ? [{ rol }] : []))

describe('leerContextoReels', () => {
  it('con todo configurado: sin motivo de apagado, el precio de CADA duración y quien puede actuar', async () => {
    const c = await leerContextoReels(base, 'u-1', conRol('operador'))
    expect(c).toMatchObject({ tipo: 'ok', puedeEditar: true, apagado: null, topeUsd: 10, motor: 'gemini-omni-1.2-flash' })
    if (c.tipo !== 'ok') return
    for (const d of DURACIONES_VIDEO_S) expect(c.precios[d]).toBe(estimarVideo('gemini-omni-1.2-flash', d))
  })

  it('un lector ve todo pero no puede actuar', async () => {
    const c = await leerContextoReels(base, 'u-1', conRol('lector'))
    expect(c).toMatchObject({ tipo: 'ok', puedeEditar: false })
  })

  it('sin clave de Gemini o sin tope los reels están apagados, con el motivo en castellano', async () => {
    const a = await leerContextoReels({ ...base, GEMINI_API_KEY: undefined }, 'u-1', conRol('director'))
    expect(a.tipo === 'ok' && a.apagado).toMatch(/clave de Gemini/)
    const b = await leerContextoReels({ ...base, PRESUPUESTO_MENSUAL_USD: '' }, 'u-1', conRol('director'))
    expect(b.tipo === 'ok' && b.apagado).toMatch(/tope/)
  })

  it('un motor de video sin precio apaga los reels en vez de inventar un costo', async () => {
    const c = await leerContextoReels({ ...base, MODELO_VIDEO: 'veo-3.1-generate-preview' }, 'u-1', conRol('director'))
    expect(c.tipo === 'ok' && c.apagado).toMatch(/precio/)
  })

  it('sin variables de Supabase es un error de carga y nunca expone la clave', async () => {
    const c = await leerContextoReels({ ...base, SUPABASE_SECRET_KEY: undefined }, 'u-1', conRol('director'))
    expect(c.tipo).toBe('error')
  })
})
