import { describe, it, expect, vi } from 'vitest'
import { PRESUPUESTO_VIDEO_MS, TIMEOUT_VIDEO_MS } from '@/lib/videos/gemini'

const manejarConfirmacionVideo = vi.hoisted(() => vi.fn(async () => new Response('ok', { status: 202 })))
const after = vi.hoisted(() => vi.fn())
vi.mock('@/lib/videos/confirmar', () => ({ manejarConfirmacionVideo }))
vi.mock('next/server', () => ({ after }))

import { maxDuration, POST } from './route'

describe('POST /api/videos/[id]/confirmar', () => {
  it('maxDuration 300 (el máximo de Hobby) y el presupuesto de Gemini entra con margen', () => {
    expect(maxDuration).toBe(300)
    expect(TIMEOUT_VIDEO_MS).toBeLessThan(maxDuration * 1000)
    // Antes de programar el trabajo la ruta gasta unos segundos (descargas, compuerta): tiene que sobrar tiempo para ffmpeg.
    expect(PRESUPUESTO_VIDEO_MS).toBeLessThanOrEqual(maxDuration * 1000 - 20_000)
  })

  it('delega con el id, el entorno y fetch, y programa el trabajo con after()', async () => {
    const request = new Request('https://app.ejemplo.com/api/videos/x/confirmar', { method: 'POST' })
    await POST(request, { params: Promise.resolve({ id: 'abc' }) })
    const [req, id, entorno, f, deps] = manejarConfirmacionVideo.mock.calls[0] as unknown as [Request, string, unknown, unknown, { programar: (t: () => Promise<void>) => void }]
    expect(req).toBe(request)
    expect(id).toBe('abc')
    expect(entorno).toBe(process.env)
    expect(f).toBe(fetch)
    const trabajo = async () => {}
    deps.programar(trabajo)
    expect(after).toHaveBeenCalledWith(trabajo)
  })
})
