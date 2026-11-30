import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

const refresh = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }))

const api = vi.hoisted(() => ({
  postEstimacionReel: vi.fn(),
  postConfirmarReel: vi.fn(),
  getEstadoReel: vi.fn(),
  postArmarReel: vi.fn(),
  postAprobarReel: vi.fn(),
}))
vi.mock('./api', () => api)

import { HacerReel } from './hacer-reel'

const estimacion = (o: Record<string, unknown> = {}) => ({
  ok: true,
  estimacion: { videoId: 'v1', estimadoUsd: 0.693554, duracionS: 8, estilo: 'giro', venceEn: '2026-12-01T12:15:00Z', cierreUrl: 'https://x/cierre.png', topeUsd: 10, gastadoUsd: 1, restanteUsd: 9, excedeTope: false, ...o },
})

const props = {
  promocion: { id: 'p1', modelo: 'TRK 502', marca: 'Benelli', miniaturaUrl: 'https://x/placa.png' },
  precios: { 8: 0.693554, 15: 1.277388 },
  puedeEditar: true,
  apagado: null as string | null,
}

beforeEach(() => {
  vi.clearAllMocks()
  api.getEstadoReel.mockResolvedValue({ ok: false, status: 0, error: 'x' })
})

describe('<HacerReel>: nada se gasta sin el click en Confirmar', () => {
  it('al entrar no estima ni confirma nada', () => {
    render(<HacerReel {...props} />)
    expect(api.postEstimacionReel).not.toHaveBeenCalled()
    expect(api.postConfirmarReel).not.toHaveBeenCalled()
  })

  it('"Ver precio" estima con lo elegido (movimiento y duración) pero NO confirma', async () => {
    api.postEstimacionReel.mockResolvedValue(estimacion({ duracionS: 15, estilo: 'ruta' }))
    render(<HacerReel {...props} />)
    fireEvent.click(screen.getByRole('radio', { name: /Ruta al atardecer/ }))
    fireEvent.click(screen.getByRole('radio', { name: /15 s/ }))
    fireEvent.click(screen.getByRole('button', { name: /Ver precio/ }))
    await screen.findByRole('button', { name: /Confirmar US\$/ })
    expect(api.postEstimacionReel).toHaveBeenCalledWith({ promocionId: 'p1', estilo: 'ruta', duracionS: 15 })
    expect(api.postConfirmarReel).not.toHaveBeenCalled()
  })

  it('por defecto: 8 s y el primer movimiento', async () => {
    api.postEstimacionReel.mockResolvedValue(estimacion())
    render(<HacerReel {...props} />)
    expect(screen.getByRole('radio', { name: /8 s/ })).toBeChecked()
    fireEvent.click(screen.getByRole('button', { name: /Ver precio/ }))
    await screen.findByRole('button', { name: /Confirmar US\$/ })
    expect(api.postEstimacionReel).toHaveBeenCalledWith({ promocionId: 'p1', estilo: 'giro', duracionS: 8 })
  })

  it('el click en Confirmar manda UN solo pedido aunque se apriete dos veces seguidas', async () => {
    api.postEstimacionReel.mockResolvedValue(estimacion())
    let resolver: (v: unknown) => void = () => {}
    api.postConfirmarReel.mockReturnValue(new Promise((r) => { resolver = r }))
    render(<HacerReel {...props} />)
    fireEvent.click(screen.getByRole('button', { name: /Ver precio/ }))
    const confirmar = await screen.findByRole('button', { name: /Confirmar US\$/ })
    fireEvent.click(confirmar)
    fireEvent.click(confirmar)
    expect(api.postConfirmarReel).toHaveBeenCalledTimes(1)
    expect(api.postConfirmarReel).toHaveBeenCalledWith('v1')
    resolver({ ok: true, videoId: 'v1' })
    await waitFor(() => expect(refresh).toHaveBeenCalled())
  })

  it('cambiar el movimiento o la duración después de ver el precio descarta ese precio: hay que verlo de nuevo', async () => {
    api.postEstimacionReel.mockResolvedValue(estimacion())
    render(<HacerReel {...props} />)
    fireEvent.click(screen.getByRole('button', { name: /Ver precio/ }))
    await screen.findByRole('button', { name: /Confirmar US\$/ })
    fireEvent.click(screen.getByRole('radio', { name: /15 s/ }))
    expect(screen.queryByRole('button', { name: /Confirmar US\$/ })).toBeNull()
    expect(screen.getByRole('button', { name: /Ver precio/ })).toBeInTheDocument()
  })

  it('si no entra en lo que queda del mes no hay botón de confirmar y se explica', async () => {
    api.postEstimacionReel.mockResolvedValue(estimacion({ excedeTope: true, restanteUsd: 0.2, gastadoUsd: 9.8 }))
    render(<HacerReel {...props} />)
    fireEvent.click(screen.getByRole('button', { name: /Ver precio/ }))
    await screen.findByText(/tope/i)
    expect(screen.queryByRole('button', { name: /Confirmar US\$/ })).toBeNull()
  })

  it('un error del servidor se muestra y no queda nada para confirmar', async () => {
    api.postEstimacionReel.mockResolvedValue({ ok: false, status: 409, error: 'Solo se hacen reels de promociones aprobadas: aprobala primero.' })
    render(<HacerReel {...props} />)
    fireEvent.click(screen.getByRole('button', { name: /Ver precio/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/aprobadas/)
    expect(screen.queryByRole('button', { name: /Confirmar US\$/ })).toBeNull()
  })

  it('si al confirmar supera el tope se muestra y no se arranca nada', async () => {
    api.postEstimacionReel.mockResolvedValue(estimacion())
    api.postConfirmarReel.mockResolvedValue({ ok: false, status: 402, error: 'Supera el tope mensual.', restanteUsd: 0.1, topeUsd: 10 })
    render(<HacerReel {...props} />)
    fireEvent.click(screen.getByRole('button', { name: /Ver precio/ }))
    fireEvent.click(await screen.findByRole('button', { name: /Confirmar US\$/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/tope/i)
    expect(screen.queryByRole('button', { name: /Confirmar US\$/ })).toBeNull()
  })
})

describe('<HacerReel>: permisos y apagado', () => {
  it('el lector ve las opciones pero ningún botón que gaste', () => {
    render(<HacerReel {...props} puedeEditar={false} />)
    expect(screen.queryByRole('button', { name: /Ver precio/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Confirmar/ })).toBeNull()
    expect(screen.getByRole('note')).toHaveTextContent(/solo permite ver/i)
  })

  it('con los reels apagados se explica el motivo y no se puede pedir precio', () => {
    render(<HacerReel {...props} apagado="Hacer reels está apagado: falta la clave de Gemini." />)
    expect(screen.getByRole('status')).toHaveTextContent(/apagado/)
    expect(screen.queryByRole('button', { name: /Ver precio/ })).toBeNull()
  })
})
