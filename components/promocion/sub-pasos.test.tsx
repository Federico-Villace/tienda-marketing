import { describe, it, expect, vi } from 'vitest'
import { useState } from 'react'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { BarraPartes, IndicePartes, usarCambioDeParte } from './sub-pasos'
import type { Parte } from '@/lib/promocion/partes-placa'

const partes = [
  { id: 'diseno', nombre: 'Diseño', faltas: [] as string[] },
  { id: 'textos', nombre: 'Textos', faltas: ['sacar los emojis de la línea extra'] },
  { id: 'imagen', nombre: 'Imagen', faltas: [] as string[] },
  { id: 'revisar', nombre: 'Revisar', faltas: [] as string[] },
] as const satisfies readonly { id: Parte; nombre: string; faltas: string[] }[]

function Caja({ inicial = 'diseno', antes }: { inicial?: Parte; antes?: () => Promise<boolean> }) {
  const [actual, setActual] = useState<Parte>(inicial)
  const { ir, ocupado } = usarCambioDeParte(antes, setActual)
  return (
    <>
      <IndicePartes partes={partes} actual={actual} ir={ir} ocupado={ocupado} />
      <BarraPartes partes={partes} actual={actual} ir={ir} ocupado={ocupado} anteriorHref="/promocionar/p1?paso=3" />
      <p data-testid="actual">{actual}</p>
    </>
  )
}

describe('<BarraPartes>', () => {
  it('Siguiente avanza a la parte que sigue', async () => {
    render(<Caja />)
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/ }))
    await waitFor(() => expect(screen.getByTestId('actual')).toHaveTextContent('textos'))
  })

  it('con algo faltante Siguiente queda apagado y dice qué falta', () => {
    render(<Caja inicial="textos" />)
    const siguiente = screen.getByRole('button', { name: /Siguiente/ })
    expect(siguiente).toBeDisabled()
    expect(siguiente).toHaveAccessibleDescription(/sacar los emojis/)
    expect(screen.getByText(/Para seguir falta: sacar los emojis de la línea extra/)).toBeInTheDocument()
  })

  it('en la primera parte Anterior es un link al paso anterior; en la última no hay Siguiente', () => {
    const { unmount } = render(<Caja />)
    expect(screen.getByRole('link', { name: /Anterior/ })).toHaveAttribute('href', '/promocionar/p1?paso=3')
    unmount()
    render(<Caja inicial="revisar" />)
    expect(screen.queryByRole('button', { name: /Siguiente/ })).toBeNull()
    expect(screen.getByRole('button', { name: /Anterior/ })).toBeInTheDocument()
  })

  it('espera a que se guarde lo pendiente antes de cambiar, y si no se pudo guardar no cambia', async () => {
    let termina!: (ok: boolean) => void
    const antes = vi.fn(() => new Promise<boolean>((r) => (termina = r)))
    render(<Caja antes={antes} />)
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/ }))
    expect(screen.getByTestId('actual')).toHaveTextContent('diseno')
    await act(async () => termina(false))
    expect(screen.getByTestId('actual')).toHaveTextContent('diseno')
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/ }))
    await act(async () => termina(true))
    expect(screen.getByTestId('actual')).toHaveTextContent('textos')
  })

  it('un doble click no avanza dos partes', async () => {
    let termina!: (ok: boolean) => void
    const antes = vi.fn(() => new Promise<boolean>((r) => (termina = r)))
    render(<Caja antes={antes} />)
    const siguiente = screen.getByRole('button', { name: /Siguiente/ })
    fireEvent.click(siguiente)
    fireEvent.click(siguiente)
    await act(async () => termina(true))
    expect(antes).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('actual')).toHaveTextContent('textos')
  })
})

describe('<IndicePartes>', () => {
  it('marca la parte actual y deja ir a cualquiera (navegar es gratis)', async () => {
    render(<Caja />)
    expect(screen.getByRole('button', { name: /Diseño/ })).toHaveAttribute('aria-current', 'step')
    fireEvent.click(screen.getByRole('button', { name: /Revisar/ }))
    await waitFor(() => expect(screen.getByTestId('actual')).toHaveTextContent('revisar'))
  })
})
