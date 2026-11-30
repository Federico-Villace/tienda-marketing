import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

const refresh = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))
const api = vi.hoisted(() => ({ postAprobarReel: vi.fn(), postArmarReel: vi.fn() }))
vi.mock('./api', () => api)

import { ReproductorReel } from './reproductor-reel'
import type { ReelVista } from '@/lib/videos/lista'

const reel = (o: Partial<ReelVista> = {}): ReelVista => ({
  id: 'v1', estado: 'listo', estilo: 'giro', duracionS: 8, error: null, costoUsd: 0.55, aprobado: false, creadoEn: '2026-12-01T10:00:00Z', iniciadoEn: null,
  videoUrl: 'https://x/reel.mp4', descargaUrl: 'https://x/reel.mp4&download=reel.mp4', puedeArmarDeNuevo: false, ...o,
})

beforeEach(() => vi.clearAllMocks())

describe('<ReproductorReel>', () => {
  it('muestra el video y el link para descargarlo', () => {
    const { container } = render(<ReproductorReel reel={reel()} puedeEditar />)
    expect(container.querySelector('video')).toHaveAttribute('src', 'https://x/reel.mp4')
    expect(screen.getByRole('link', { name: /Descargar/ })).toHaveAttribute('href', 'https://x/reel.mp4&download=reel.mp4')
  })

  it('aprobar manda UN pedido aunque se apriete dos veces, y refresca', async () => {
    let resolver: (v: unknown) => void = () => {}
    api.postAprobarReel.mockReturnValue(new Promise((r) => { resolver = r }))
    render(<ReproductorReel reel={reel()} puedeEditar />)
    const b = screen.getByRole('button', { name: /Aprobar este reel/ })
    fireEvent.click(b)
    fireEvent.click(b)
    expect(api.postAprobarReel).toHaveBeenCalledTimes(1)
    resolver({ ok: true })
    await waitFor(() => expect(refresh).toHaveBeenCalled())
  })

  it('el lector mira y descarga pero no ve ningún control de cambio', () => {
    render(<ReproductorReel reel={reel()} puedeEditar={false} />)
    expect(screen.getByRole('link', { name: /Descargar/ })).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('un error al aprobar se muestra', async () => {
    api.postAprobarReel.mockResolvedValue({ ok: false, status: 409, error: 'El reel todavía no está listo.' })
    render(<ReproductorReel reel={reel()} puedeEditar />)
    fireEvent.click(screen.getByRole('button', { name: /Aprobar este reel/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/todavía no está listo/)
  })

  it('uno ya aprobado no vuelve a ofrecer aprobar', () => {
    render(<ReproductorReel reel={reel({ aprobado: true })} puedeEditar />)
    expect(screen.queryByRole('button', { name: /Aprobar este reel/ })).toBeNull()
  })
})
