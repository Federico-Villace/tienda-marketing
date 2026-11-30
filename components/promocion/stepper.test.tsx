import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
const consulta = vi.hoisted(() => ({ actual: new URLSearchParams() }))
vi.mock('next/navigation', () => ({ useSearchParams: () => consulta.actual }))

import { NOMBRES_PASOS, Stepper } from './stepper'

const hrefs = [1, 2, 3, 4, 5, 6].map((n) => `/promocionar/abc?paso=${n}`)

describe('<Stepper>', () => {
  it('es una lista ordenada con los 6 pasos y su nombre', () => {
    render(<Stepper visible={3} alcanzados={[1, 2, 3]} hrefs={hrefs} />)
    const lista = screen.getByRole('list')
    expect(lista.tagName).toBe('OL')
    expect(screen.getAllByRole('listitem')).toHaveLength(6)
    for (const n of NOMBRES_PASOS) expect(screen.getAllByText(n).length).toBeGreaterThan(0)
  })

  it('anuncia "Paso 3 de 6" y marca el paso visible con aria-current="step"', () => {
    render(<Stepper visible={3} alcanzados={[1, 2, 3]} hrefs={hrefs} />)
    expect(screen.getByText('Paso 3 de 6')).toBeInTheDocument()
    const actual = screen.getAllByRole('listitem').filter((li) => li.querySelector('[aria-current="step"]'))
    expect(actual).toHaveLength(1)
    expect(actual[0]).toHaveTextContent(/Texto para publicar/)
  })

  it('solo se navega a los pasos alcanzados y distintos del visible', () => {
    render(<Stepper visible={3} alcanzados={[1, 2, 3]} hrefs={hrefs} />)
    expect(screen.getByRole('link', { name: /Qué promocionás/ })).toHaveAttribute('href', '/promocionar/abc?paso=1')
    expect(screen.getByRole('link', { name: /Cómo nos fue/ })).toHaveAttribute('href', '/promocionar/abc?paso=2')
    expect(screen.queryByRole('link', { name: /Imagen/ })).toBeNull()
    expect(screen.queryByRole('link', { name: /Aprobar/ })).toBeNull()
    expect(screen.queryByRole('link', { name: /Texto para publicar/ })).toBeNull()
  })

  it('lee el estado de cada paso (hecho, actual, pendiente) para quien no ve los colores', () => {
    render(<Stepper visible={2} alcanzados={[1, 2, 3]} hrefs={hrefs} pasoActual={3} />)
    expect(screen.getAllByText('(hecho)').length).toBe(1)
    expect(screen.getAllByText('(te toca)').length).toBe(1)
    expect(screen.getAllByText('(paso que estás viendo)').length).toBe(1)
    expect(screen.getAllByText('(pendiente)').length).toBe(3)
  })
})

describe('<Stepper> · encabezado corto del celu', () => {
  it('dice en qué paso está y expone el avance como barra de progreso', () => {
    render(<Stepper visible={3} alcanzados={[1, 2, 3]} hrefs={hrefs} />)
    const barra = screen.getByRole('progressbar', { name: 'Avance de la promoción' })
    expect(barra).toHaveAttribute('aria-valuenow', '3')
    expect(barra).toHaveAttribute('aria-valuemin', '1')
    expect(barra).toHaveAttribute('aria-valuemax', '6')
  })
})

describe('<Stepper> · la parte del paso 4', () => {
  it('en el paso 4 el encabezado del celu dice en qué parte estás', () => {
    consulta.actual = new URLSearchParams('paso=4&parte=textos')
    render(<Stepper visible={4} alcanzados={[1, 2, 3, 4]} hrefs={hrefs} />)
    expect(screen.getByText(/Imagen y texto de la placa · Textos/)).toBeInTheDocument()
    consulta.actual = new URLSearchParams()
  })

  it('una parte inventada o en otro paso no se muestra', () => {
    consulta.actual = new URLSearchParams('parte=zzz')
    const { unmount } = render(<Stepper visible={4} alcanzados={[1, 2, 3, 4]} hrefs={hrefs} />)
    expect(screen.queryByText(/ · /)).toBeNull()
    unmount()
    consulta.actual = new URLSearchParams('parte=textos')
    render(<Stepper visible={3} alcanzados={[1, 2, 3]} hrefs={hrefs} />)
    expect(screen.queryByText(/ · Textos/)).toBeNull()
    consulta.actual = new URLSearchParams()
  })
})
