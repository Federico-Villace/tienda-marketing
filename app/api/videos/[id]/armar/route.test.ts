import { describe, it, expect, vi } from 'vitest'

const manejarArmarDeNuevo = vi.hoisted(() => vi.fn(async () => new Response('ok', { status: 200 })))
vi.mock('@/lib/videos/armar-de-nuevo', () => ({ manejarArmarDeNuevo }))

import { maxDuration, POST } from './route'

describe('POST /api/videos/[id]/armar', () => {
  it('maxDuration 60 y delega con el id', async () => {
    expect(maxDuration).toBe(60)
    const request = new Request('https://app.ejemplo.com/api/videos/abc/armar', { method: 'POST' })
    await POST(request, { params: Promise.resolve({ id: 'abc' }) })
    expect((manejarArmarDeNuevo.mock.calls[0] as unknown as [Request, string])[1]).toBe('abc')
  })
})
