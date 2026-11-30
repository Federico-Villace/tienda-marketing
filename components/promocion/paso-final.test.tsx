import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

const router = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => router }))

import { PasoFinal } from './paso-final'
import { textoPublicado } from '@/lib/contenidista/limites'
import { vistaDePromocion } from '@/lib/promocion/vista'
import { copyDePrueba, filaPromocion } from '@/lib/promocion/fixture'

const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status })
const copy = copyDePrueba()
const aprobada = vistaDePromocion(filaPromocion({ id: 'p1', revision: 7, estado: 'aprobada', copy, plantilla: 'oferta_abajo', escena_creativo_id: 'e', placa_ruta: 'r', placa_hash: 'h' }))
const props = { promocion: aprobada, placa: { url: 'https://x/final.png', descarga: 'https://x/final.png?download=trk-502-4x5.png' }, puedeEditar: true }

beforeEach(() => {
  router.push.mockClear()
  router.refresh.mockClear()
})
afterEach(() => vi.unstubAllGlobals())

describe('<PasoFinal>', () => {
  it('muestra la imagen y la deja bajar con su nombre', () => {
    render(<PasoFinal {...props} />)
    expect(screen.getByAltText(/Imagen final de TRK 502/)).toHaveAttribute('src', 'https://x/final.png')
    const bajar = screen.getByRole('link', { name: 'Descargar imagen' })
    expect(bajar).toHaveAttribute('href', 'https://x/final.png?download=trk-502-4x5.png')
    expect(bajar).toHaveAttribute('download')
  })

  it('"Copiar texto" copia el copy con los hashtags, tal como se publica', async () => {
    const escribir = vi.fn(async () => {})
    vi.stubGlobal('navigator', { clipboard: { writeText: escribir } })
    render(<PasoFinal {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'Copiar texto para publicar' }))
    await waitFor(() => expect(escribir).toHaveBeenCalledWith(textoPublicado(copy)))
    expect(await screen.findByRole('status')).toHaveTextContent('Texto copiado')
  })

  it('si el navegador no deja copiar, muestra el texto seleccionado para copiarlo a mano', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn(async () => { throw new Error('denegado') }) } })
    render(<PasoFinal {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'Copiar texto para publicar' }))
    const area = await screen.findByLabelText('Texto para copiar')
    expect(area).toHaveValue(textoPublicado(copy))
    expect(screen.getByRole('status')).toHaveTextContent(/Copialo a mano/)
  })

  it('sin API de portapapeles también cae al texto seleccionado', async () => {
    vi.stubGlobal('navigator', {})
    render(<PasoFinal {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'Copiar texto para publicar' }))
    expect(await screen.findByLabelText('Texto para copiar')).toBeInTheDocument()
  })

  it('avisa que publicar en Meta llega en la próxima etapa', () => {
    render(<PasoFinal {...props} />)
    expect(screen.getByText(/Publicar en Meta llega en la próxima etapa/)).toBeInTheDocument()
  })

  it('ofrece hacer un reel con esta promoción (un link a /reels, que lo ve también el lector)', () => {
    render(<PasoFinal {...props} />)
    expect(screen.getByRole('link', { name: /Hacer un reel con esta promoción/ })).toHaveAttribute('href', '/reels/p1')
    render(<PasoFinal {...props} puedeEditar={false} />)
    expect(screen.getAllByRole('link', { name: /Hacer un reel con esta promoción/ })).toHaveLength(2)
  })

  it('una placa de varias motos no ofrece reel (por ahora son de una sola moto)', () => {
    const varias = vistaDePromocion(filaPromocion({ id: 'p2', estado: 'aprobada', copy, plantilla: 'varias_motos', placa_ruta: 'r', placa_hash: 'h', motos_extra: [{ fotoId: 'f2', modelo: 'X', precio: { moneda: 'ARS', monto: 1 }, promo: { tipo: 'ninguna', detalle: '' } }] } as never))
    render(<PasoFinal {...props} promocion={varias} />)
    expect(screen.queryByRole('link', { name: /Hacer un reel/ })).toBeNull()
  })

  it('ofrece armar otra promoción y ver todas', () => {
    render(<PasoFinal {...props} />)
    expect(screen.getByRole('link', { name: 'Armar otra promoción' })).toHaveAttribute('href', '/promocionar/nueva')
    expect(screen.getByRole('link', { name: 'Ver todas las promociones' })).toHaveAttribute('href', '/promocionar')
  })

  it('volver a editar reabre la promoción y lleva al paso 4', async () => {
    const f = vi.fn(async () => json({ promocion: { ...aprobada, estado: 'borrador', revision: 8 } }))
    vi.stubGlobal('fetch', f)
    render(<PasoFinal {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'Volver a editar' }))
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/promocionar/p1?paso=4&parte=revisar'))
    expect(JSON.parse(String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toEqual({ revision: 7, accion: 'reabrir' })
  })

  it('un lector puede bajar y copiar, pero no reabrir', () => {
    render(<PasoFinal {...props} puedeEditar={false} />)
    expect(screen.getByRole('link', { name: 'Descargar imagen' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Volver a editar' })).toBeNull()
  })

  it('sin URL de la imagen lo dice en vez de dejar un botón roto', () => {
    render(<PasoFinal {...props} placa={null} />)
    expect(screen.queryByRole('link', { name: 'Descargar imagen' })).toBeNull()
    expect(screen.getByText(/No se pudo mostrar la imagen/)).toBeInTheDocument()
  })
})

describe('<PasoFinal> · copia fiel (ADR-040)', () => {
  const copia = vistaDePromocion(filaPromocion({ id: 'p1', revision: 7, estado: 'aprobada', copy, plantilla: 'copia_fiel', escena_creativo_id: 'e', placa_ruta: 'r', placa_hash: 'h', inspiracion_foto_id: 'i1' }))
  const datos = { formatosExtra: [], apagado: null, topeUsd: 10, gastadoUsd: 1, motor: 'gemini-3-pro-image' }

  it('ofrece los formatos de la copia fiel: el de la placa gratis y los otros con su precio', () => {
    render(<PasoFinal {...props} promocion={copia} copia={datos} />)
    expect(screen.getByTestId('botones-formatos-copia')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Descargar Feed 4:5 (gratis)' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cuadrado 1:1 · Ver precio' })).toBeInTheDocument()
    expect(screen.queryByTestId('botones-formatos')).toBeNull()
  })
  it('el lector no ve los formatos', () => {
    render(<PasoFinal {...props} promocion={copia} copia={datos} puedeEditar={false} />)
    expect(screen.queryByTestId('botones-formatos-copia')).toBeNull()
  })
  it('una plantilla de siempre sigue con sus formatos gratis', () => {
    render(<PasoFinal {...props} promocion={{ ...aprobada, plantilla: 'impactante_textura' }} copia={datos} />)
    expect(screen.getByTestId('botones-formatos')).toBeInTheDocument()
    expect(screen.queryByTestId('botones-formatos-copia')).toBeNull()
  })
})

describe('<PasoFinal> · resumen de lo hecho', () => {
  const resumen = {
    marca: 'Benelli Store Quilmes',
    motos: [{ modelo: 'TRK 502', precio: '$ 4.500.000', promo: '12 cuotas sin interés' }],
    texto: 'Tu próxima aventura',
    diseno: 'Impactante',
    fondo: null,
    imagenes: { cantidad: 2, motor: 'gemini-nano-banana-2.1' },
    formatosExtra: 0,
    aprobacion: { version: 1, aprobadoEn: '2026-10-25T15:00:00+00:00' },
    costoIa: { usd: 0.09, aprox: false },
  }

  it('muestra lo que se armó y el costo de ESTA promoción, sin ningún control propio', () => {
    render(<PasoFinal {...props} resumen={resumen} />)
    const r = screen.getByRole('region', { name: 'Resumen de lo que hiciste' })
    expect(r).toHaveTextContent('TRK 502')
    expect(r).toHaveTextContent('US$ 0,09')
    expect(r.querySelectorAll('button, a, input, select, textarea')).toHaveLength(0)
  })

  it('si a una generación le faltó el costo real, el total dice aprox.', () => {
    render(<PasoFinal {...props} resumen={{ ...resumen, costoIa: { usd: 0.09, aprox: true } }} />)
    expect(screen.getByRole('region', { name: 'Resumen de lo que hiciste' })).toHaveTextContent('US$ 0,09 aprox.')
  })

  it('un lector lo ve igual, sin botones de edición', () => {
    render(<PasoFinal {...props} puedeEditar={false} resumen={resumen} />)
    expect(screen.getByRole('region', { name: 'Resumen de lo que hiciste' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Volver a editar' })).toBeNull()
  })
})
