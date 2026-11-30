import { describe, it, expect, vi } from 'vitest'

const manejarAprobarVideo = vi.hoisted(() => vi.fn(async () => new Response('ok', { status: 200 })))
vi.mock('@/lib/videos/aprobar', () => ({ manejarAprobarVideo }))

import { maxDuration, POST } from './route'

describe('POST /api/videos/[id]/aprobar', () => {
  it('maxDuration 30 y delega con el id', async () => {
    expect(maxDuration).toBe(30)
    const request = new Request('https://app.ejemplo.com/api/videos/abc/aprobar', { method: 'POST' })
    await POST(request, { params: Promise.resolve({ id: 'abc' }) })
    expect((manejarAprobarVideo.mock.calls[0] as unknown as [Request, string])[1]).toBe('abc')
  })
})
