import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ListaReels } from './lista-reels'
import type { PromoReelVista } from '@/lib/videos/lista'

const promo = (o: Partial<PromoReelVista> = {}): PromoReelVista => ({
  id: 'p1', marca: 'Benelli', modelo: 'TRK 502', precio: '$ 4.500.000', miniaturaUrl: 'https://x/placa.png', disponible: true, motivo: null, reels: [], ...o,
})

describe('<ListaReels>', () => {
  it('sin promociones aprobadas explica qué hacer y lleva a Promociones', () => {
    render(<ListaReels promociones={[]} />)
    expect(screen.getByRole('link', { name: /Ir a Promociones/ })).toHaveAttribute('href', '/promocionar')
  })

  it('cada promoción aprobada lleva a su pantalla para hacer el reel', () => {
    render(<ListaReels promociones={[promo()]} />)
    expect(screen.getByRole('link', { name: /Hacer un reel/ })).toHaveAttribute('href', '/reels/p1')
  })

  it('una placa de varias motos no tiene botón: se explica por qué', () => {
    render(<ListaReels promociones={[promo({ disponible: false, motivo: 'Por ahora los reels son de una sola moto: esta placa lleva varias.' })]} />)
    expect(screen.queryByRole('link', { name: /reel/i })).toBeNull()
    expect(screen.getByText(/una sola moto/)).toBeInTheDocument()
  })

  it('muestra el estado de los reels que ya tiene, y marca los que fallaron', () => {
    render(
      <ListaReels
        promociones={[
          promo({
            reels: [
              { id: 'a', estado: 'generando', estilo: 'giro', duracionS: 8, error: null, costoUsd: 0.7, aprobado: false, creadoEn: '2026-12-01T10:00:00Z', iniciadoEn: null, videoUrl: null, descargaUrl: null, puedeArmarDeNuevo: false },
              { id: 'b', estado: 'fallido', estilo: 'ruta', duracionS: 15, error: 'x', costoUsd: 0, aprobado: false, creadoEn: '2026-12-01T09:00:00Z', iniciadoEn: null, videoUrl: null, descargaUrl: null, puedeArmarDeNuevo: false },
            ],
          }),
        ]}
      />,
    )
    expect(screen.getByText('Generando…')).toBeInTheDocument()
    expect(screen.getByText('Falló')).toBeInTheDocument()
  })
})
