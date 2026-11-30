import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act } from '@testing-library/react'

const refresh = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))
const api = vi.hoisted(() => ({ getEstadoReel: vi.fn(), postArmarReel: vi.fn(), postAprobarReel: vi.fn() }))
vi.mock('./api', () => api)

import { PERIODO_SONDEO_MS, ProgresoReel } from './progreso-reel'

const reel = (o: Record<string, unknown> = {}) => ({
  id: 'v1', estado: 'generando', estilo: 'giro', duracionS: 8, error: null, costoUsd: 0.69, aprobado: false, creadoEn: '2026-12-01T10:00:00Z', iniciadoEn: '2026-12-01T10:00:05Z',
  videoUrl: null, descargaUrl: null, puedeArmarDeNuevo: false, ...o,
})

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  document.title = 'Reels'
})
afterEach(() => vi.useRealTimers())

const avanzar = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

describe('<ProgresoReel>', () => {
  it('pregunta cómo va cada 5 s mientras está en marcha, y deja de preguntar cuando termina', async () => {
    api.getEstadoReel.mockResolvedValueOnce({ ok: true, reel: reel() }).mockResolvedValueOnce({ ok: true, reel: reel({ estado: 'armando' }) }).mockResolvedValue({ ok: true, reel: reel({ estado: 'listo', videoUrl: 'https://x/r.mp4', descargaUrl: 'https://x/r.mp4&download=r.mp4' }) })
    render(<ProgresoReel videoId="v1" puedeEditar />)
    await avanzar(0)
    expect(PERIODO_SONDEO_MS).toBe(5000)
    expect(api.getEstadoReel).toHaveBeenCalledTimes(1)
    await avanzar(PERIODO_SONDEO_MS)
    expect(api.getEstadoReel).toHaveBeenCalledTimes(2)
    await avanzar(PERIODO_SONDEO_MS)
    expect(api.getEstadoReel).toHaveBeenCalledTimes(3)
    expect(document.title).toMatch(/Reel listo/)
    await avanzar(PERIODO_SONDEO_MS * 3)
    expect(api.getEstadoReel).toHaveBeenCalledTimes(3)
    expect(refresh).toHaveBeenCalled()
  })

  it('al salir de la pantalla el sondeo se corta y el título vuelve a ser el de antes', async () => {
    api.getEstadoReel.mockResolvedValue({ ok: true, reel: reel() })
    const { unmount } = render(<ProgresoReel videoId="v1" puedeEditar />)
    await avanzar(0)
    unmount()
    const llamadas = api.getEstadoReel.mock.calls.length
    await avanzar(PERIODO_SONDEO_MS * 4)
    expect(api.getEstadoReel).toHaveBeenCalledTimes(llamadas)
    expect(document.title).toBe('Reels')
  })

  it('si falla muestra por qué; con el clip guardado ofrece armarlo de nuevo gratis (solo a quien puede actuar)', async () => {
    api.getEstadoReel.mockResolvedValue({ ok: true, reel: reel({ estado: 'fallido', error: 'No se pudo armar el reel.', puedeArmarDeNuevo: true }) })
    const { unmount } = render(<ProgresoReel videoId="v1" puedeEditar />)
    await avanzar(0)
    expect(screen.getByRole('alert')).toHaveTextContent(/No se pudo armar/)
    expect(screen.getByRole('button', { name: /Armar de nuevo/ })).toBeInTheDocument()
    unmount()
    render(<ProgresoReel videoId="v1" puedeEditar={false} />)
    await avanzar(0)
    expect(screen.queryByRole('button', { name: /Armar de nuevo/ })).toBeNull()
  })

  it('un error de red al preguntar no rompe: sigue intentando', async () => {
    api.getEstadoReel.mockResolvedValueOnce({ ok: false, status: 0, error: 'sin red' }).mockResolvedValue({ ok: true, reel: reel({ estado: 'armando' }) })
    render(<ProgresoReel videoId="v1" puedeEditar />)
    await avanzar(0)
    await avanzar(PERIODO_SONDEO_MS)
    expect(api.getEstadoReel).toHaveBeenCalledTimes(2)
    expect(screen.getByText(/Armando el video/)).toBeInTheDocument()
  })
})
