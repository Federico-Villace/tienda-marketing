import { describe, it, expect, vi } from 'vitest'

const manejarEstadoVideo = vi.hoisted(() => vi.fn(async () => new Response('ok', { status: 200 })))
vi.mock('@/lib/videos/estado', () => ({ manejarEstadoVideo }))

import { GET, maxDuration } from './route'

describe('GET /api/videos/[id]', () => {
  it('maxDuration 30 y delega con el id', async () => {
    expect(maxDuration).toBe(30)
    const request = new Request('https://app.ejemplo.com/api/videos/abc')
    await GET(request, { params: Promise.resolve({ id: 'abc' }) })
    const [req, id, entorno, f] = manejarEstadoVideo.mock.calls[0] as unknown as [Request, string, unknown, unknown]
    expect([req, id, entorno, f]).toEqual([request, 'abc', process.env, fetch])
  })
})
