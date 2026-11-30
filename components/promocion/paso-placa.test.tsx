import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'

const router = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => router }))

import { PasoPlaca } from './paso-placa'
import { vistaDePromocion } from '@/lib/promocion/vista'
import { copyDePrueba, filaPromocion, ID_ESCENA } from '@/lib/promocion/fixture'
import type { DetallePromocion } from '@/lib/promocion/pantalla'
import { plantillaDePrueba } from '@/lib/promocion/referencia/fixture'

const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status })
const fuentes = { titulo: 'Anton', texto: 'Inter' }
const base = vistaDePromocion(filaPromocion({ id: 'p1', revision: 5, copy: copyDePrueba(), copy_opcion: 1, titular: null }))
const escena = (o: Partial<DetallePromocion['escenas'][number]['creativos'][number]> = {}) => ({
  id: ID_ESCENA, generacionId: 'g1', orden: 1, url: 'https://x/e1.jpg', ancho: 1024, alto: 1280, costoUsd: 0.04, error: null, elegida: false, esLaElegida: false, ...o,
})
const gen = (creativos = [escena()]) => ({
  generacion: { id: 'g1', estado: 'ok', motor: 'gemini-nano-banana-2.1', cantidad: 2, costoEstimadoUsd: 0.09, costoRealUsd: 0.08, error: null, creadoEn: '2026-10-25T12:00:00+00:00', interrumpida: false, edicion: 'promocion' },
  creativos,
})
const props = {
  promocion: base, marca: 'Benelli Store Quilmes', fotoUrl: 'https://x/foto.jpg', escenas: [] as DetallePromocion['escenas'], placaUrl: null as string | null,
  puedeEditar: true, apagado: null as string | null, topeUsd: 10 as number | null, gastadoUsd: 1, motor: 'gemini-nano-banana-2.1', fuentes,
  inspiracion: null as { id: string; url: string | null; borrada: boolean } | null,
}
const conDiseno = { ...base, plantilla: 'oferta_abajo', fondo: 'fondo_estudio' }
const estimacion = (o: Record<string, unknown> = {}) => ({ generacion: { id: 'g9', motor: 'gemini-nano-banana-2.1', cantidad: 2, aspecto: '4:5', porImagenUsd: 0.045, listaUsd: 0.0672, costoEstimadoUsd: 0.09, venceEn: '2026-10-25T13:00:00Z', origen: 'promocion' }, mes: { gastadoUsd: 1, topeUsd: 10 }, excedeTope: false, ...o })

beforeEach(() => {
  router.refresh.mockClear()
  router.push.mockClear()
})
afterEach(() => vi.unstubAllGlobals())

const cuerpoDe = (f: { mock: { calls: unknown[][] } }, i = 0) => JSON.parse(String((f.mock.calls[i] as unknown as [string, RequestInit])[1].body))

describe('<PasoPlaca> · diseño: estilo, dónde va el texto y dónde va la moto', () => {
  it('son tres controles de una línea cada uno, sin repetirse: estilo (2), texto (3) y moto (3)', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="diseno" />)
    expect(within(screen.getByRole('radiogroup', { name: 'Estilo' })).getAllByRole('radio').map((r) => r.getAttribute('aria-label') ?? r.closest('label')?.textContent)).toHaveLength(2)
    expect(screen.getByRole('radio', { name: /Degradado/ })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Panel liso/ })).toBeInTheDocument()
    const texto = screen.getByRole('radiogroup', { name: 'Dónde va el texto' })
    expect(within(texto).getAllByRole('radio')).toHaveLength(3)
    for (const n of ['Arriba', 'Abajo', 'Al costado']) expect(within(texto).getByRole('radio', { name: new RegExp(n) })).toBeInTheDocument()
    const moto = screen.getByRole('radiogroup', { name: 'Dónde va la moto' })
    for (const n of ['Izquierda', 'Centro', 'Derecha']) expect(within(moto).getByRole('radio', { name: new RegExp(n) })).toBeInTheDocument()
  })

  it('refleja el diseño guardado', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="diseno" promocion={{ ...base, plantilla: 'catalogo_arriba', fondo: 'fondo_estudio', posicionMoto: 'derecha' }} />)
    expect(screen.getByRole('radio', { name: /Panel liso/ })).toBeChecked()
    expect(within(screen.getByRole('radiogroup', { name: 'Dónde va el texto' })).getByRole('radio', { name: /Arriba/ })).toBeChecked()
    expect(within(screen.getByRole('radiogroup', { name: 'Dónde va la moto' })).getByRole('radio', { name: /Derecha/ })).toBeChecked()
  })

  it('elegir un estilo guarda el diseño (abajo por defecto) con el fondo sugerido y la revisión que veía', async () => {
    const f = vi.fn(async () => json({ promocion: { ...base, revision: 6, plantilla: 'catalogo', fondo: 'fondo_estudio' }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="diseno" />)
    fireEvent.click(screen.getByRole('radio', { name: /Panel liso/ }))
    await waitFor(() => expect(screen.getByRole('radio', { name: /Panel liso/ })).toBeChecked())
    expect(cuerpoDe(f)).toEqual({ revision: 5, plantilla: 'catalogo', fondo: 'fondo_estudio' })
  })

  it('elegir dónde va el texto conserva el estilo y respeta un fondo ya elegido', async () => {
    const f = vi.fn(async () => json({ promocion: { ...base, revision: 6, plantilla: 'catalogo_arriba', fondo: 'escenario_ruta' }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="diseno" promocion={{ ...base, plantilla: 'catalogo', fondo: 'escenario_ruta' }} />)
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Dónde va el texto' })).getByRole('radio', { name: /Arriba/ }))
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(cuerpoDe(f)).toEqual({ revision: 5, plantilla: 'catalogo_arriba', fondo: 'escenario_ruta' })
  })

  it('al costado, si la moto estaba al centro, la pasa a la izquierda en el mismo guardado (no hay estado inválido)', async () => {
    const f = vi.fn(async () => json({ promocion: { ...base, revision: 6, plantilla: 'oferta_costado', fondo: 'fondo_estudio', posicionMoto: 'izquierda' }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="diseno" promocion={{ ...base, plantilla: 'oferta_abajo', fondo: 'fondo_estudio' }} />)
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Dónde va el texto' })).getByRole('radio', { name: /Al costado/ }))
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(cuerpoDe(f)).toEqual({ revision: 5, plantilla: 'oferta_costado', fondo: 'fondo_estudio', posicionMoto: 'izquierda' })
  })

  it('con el texto al costado la moto no puede ir al centro (queda deshabilitado y lo explica)', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="diseno" promocion={{ ...base, plantilla: 'oferta_costado', fondo: 'fondo_estudio', posicionMoto: 'derecha' }} />)
    expect(within(screen.getByRole('radiogroup', { name: 'Dónde va la moto' })).getByRole('radio', { name: /Centro/ })).toBeDisabled()
    expect(screen.getByText(/el texto va del lado opuesto/)).toBeInTheDocument()
  })

  it('elegir dónde va la moto la guarda sola', async () => {
    const f = vi.fn(async () => json({ promocion: { ...base, revision: 6, posicionMoto: 'derecha' }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="diseno" />)
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Dónde va la moto' })).getByRole('radio', { name: /Derecha/ }))
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(cuerpoDe(f)).toEqual({ revision: 5, posicionMoto: 'derecha' })
  })

  it('el fondo se elige aparte, con nombre y descripción', async () => {
    const f = vi.fn(async () => json({ promocion: { ...conDiseno, revision: 6, fondo: 'escenario_urbano' }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={conDiseno} />)
    fireEvent.click(screen.getByRole('radio', { name: /Escenario urbano/ }))
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(cuerpoDe(f)).toEqual({ revision: 5, fondo: 'escenario_urbano' })
  })
})

describe('<PasoPlaca> · generar la imagen (compuerta de costo)', () => {
  it('"Ver precio" no se habilita hasta elegir diseño y fondo', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" />)
    expect(screen.getByRole('button', { name: 'Ver precio' })).toBeDisabled()
  })

  it('estima SIN precio del cliente, muestra el monto y recién "Confirmar" gasta', async () => {
    const f = vi.fn(async (u: string) => {
      if (u === '/api/generaciones') return json(estimacion(), 201)
      return json({ generacion: { id: 'g9', estado: 'ok', costoRealUsd: 0.08, costoEstimadoUsd: 0.09, error: null }, creativos: [] })
    })
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={conDiseno} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ver precio' }))
    const confirmar = await screen.findByRole('button', { name: /Confirmar ~US\$/ })
    expect(f).toHaveBeenCalledTimes(1)
    expect(JSON.parse(String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toEqual({ promocionId: 'p1', motor: 'gemini-nano-banana-2.1', cantidad: 2 })
    expect(screen.getByText(/Recién acá se cobra/)).toBeInTheDocument()
    fireEvent.click(confirmar)
    await waitFor(() => expect(router.refresh).toHaveBeenCalled())
    expect((f.mock.calls[1] as unknown as [string])[0]).toBe('/api/generaciones/g9/confirmar')
    expect(await screen.findByText(/Costo real/)).toBeInTheDocument()
  })

  it('sin tocar "Confirmar" nunca se llama al confirmador', async () => {
    const f = vi.fn(async () => json(estimacion(), 201))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={conDiseno} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ver precio' }))
    await screen.findByRole('button', { name: /Confirmar ~US\$/ })
    expect(f.mock.calls.some((c) => String((c as unknown as [string])[0]).includes('confirmar'))).toBe(false)
  })

  it('si supera el tope del mes no se puede confirmar y lo explica', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(estimacion({ excedeTope: true }), 201)))
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={conDiseno} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ver precio' }))
    expect(await screen.findByRole('button', { name: /Confirmar ~US\$/ })).toBeDisabled()
    expect(screen.getByText(/supera lo que queda del tope mensual/)).toBeInTheDocument()
  })

  it('el 402 del servidor se dice en castellano con lo que queda', async () => {
    vi.stubGlobal('fetch', vi.fn(async (u: string) => (u === '/api/generaciones' ? json(estimacion(), 201) : json({ error: 'Supera el tope mensual.', topeUsd: 10, restanteUsd: 0.05 }, 402))))
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={conDiseno} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ver precio' }))
    fireEvent.click(await screen.findByRole('button', { name: /Confirmar ~US\$/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/Supera el tope del mes: quedan/)
  })

  it('el 410 y el 409 se explican sin jerga', async () => {
    vi.stubGlobal('fetch', vi.fn(async (u: string) => (u === '/api/generaciones' ? json(estimacion(), 201) : json({ error: 'x' }, 410))))
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={conDiseno} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ver precio' }))
    fireEvent.click(await screen.findByRole('button', { name: /Confirmar ~US\$/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/La estimación venció/)
  })

  it('apagado (sin clave o sin tope): deshabilitado con el motivo', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={conDiseno} apagado="Generar imágenes está apagado: falta la clave de Gemini. Avisale a quien administra el sistema." />)
    expect(screen.getByRole('button', { name: 'Ver precio' })).toBeDisabled()
    expect(screen.getByText(/falta la clave de Gemini/)).toBeInTheDocument()
  })

  it('un lector no ve las acciones y las opciones quedan deshabilitadas', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="diseno" promocion={conDiseno} puedeEditar={false} />)
    for (const nombre of ['Ver precio', 'Guardar titular', 'Ver la versión final']) expect(screen.queryByRole('button', { name: nombre })).toBeNull()
    for (const r of screen.getAllByRole('radio')) expect(r).toBeDisabled()
  })
})

describe('<PasoPlaca> · elegir la imagen, el titular y la versión final', () => {
  const elegida = { ...conDiseno, escenaCreativoId: ID_ESCENA }

  it('sin imágenes generadas lo dice', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={conDiseno} />)
    expect(screen.getByText(/Todavía no generaste ninguna imagen/)).toBeInTheDocument()
  })

  it('cada imagen se elige por radio; elegirla manda solo su id', async () => {
    const f = vi.fn(async () => json({ promocion: { ...conDiseno, revision: 6, escenaCreativoId: ID_ESCENA }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={conDiseno} escenas={[gen([escena(), escena({ id: 'c2', orden: 2, url: 'https://x/e2.jpg' })])]} />)
    fireEvent.click(screen.getAllByRole('radio', { name: /Usar esta imagen/ })[0]!)
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(JSON.parse(String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toEqual({ revision: 5, escenaCreativoId: ID_ESCENA })
  })

  it('una imagen que falló se muestra con su error y no se puede elegir', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={conDiseno} escenas={[gen([escena({ id: 'c3', url: null, error: 'Gemini no devolvió imagen' })])]} />)
    expect(screen.getByText('Gemini no devolvió imagen')).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: /Usar esta imagen/ })).toBeNull()
  })

  it('con una imagen elegida arma la vista previa con el precio EXACTO', () => {
    render(<PasoPlaca {...props} promocion={elegida} escenas={[gen([escena({ esLaElegida: true })])]} />)
    expect(screen.getByRole('img', { name: /Vista previa.*\$ 4\.500\.000/ })).toBeInTheDocument()
  })

  it('el titular se guarda solo (al salir del campo); si trae un monto el servidor lo rechaza y se ve', async () => {
    const f = vi.fn(async () => json({ error: 'Revisá lo que cambiaste.', errores: ['Los montos van solo en el precio. Podés poner cuotas, años, cilindrada o km.'] }, 400))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="textos" promocion={elegida} escenas={[gen([escena({ esLaElegida: true })])]} />)
    expect(screen.getByLabelText('Titular')).toHaveValue('Tu próxima aventura')
    expect(screen.queryByRole('button', { name: 'Guardar titular' })).toBeNull()
    fireEvent.change(screen.getByLabelText('Titular'), { target: { value: 'Desde 12 cuotas' } })
    fireEvent.blur(screen.getByLabelText('Titular'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Los montos van solo en el precio')
    expect(cuerpoDe(f)).toEqual({ revision: 5, titular: 'Desde 12 cuotas' })
  })

  it('"Ver la versión final" guarda antes lo pendiente (la línea extra recién escrita) y recién ahí arma la placa', async () => {
    const f = vi.fn(async (u: string) => {
      if (u === '/api/promociones/p1') return json({ promocion: { ...elegida, revision: 6, lineaExtra: 'Hot Sale' }, avisos: [] })
      return json({ url: 'https://x/final.png', hash: 'h', reutilizada: false, promocion: { ...elegida, revision: 7, lineaExtra: 'Hot Sale', placaLista: true, pasoActual: 5 } })
    })
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="textos" esperaGuardadoMs={60_000} promocion={elegida} escenas={[gen([escena({ esLaElegida: true })])]} />)
    fireEvent.change(screen.getByLabelText('Línea extra (opcional)'), { target: { value: 'Hot Sale' } })
    // Antes de salir de la parte se guarda lo escrito (el guardado automático espera): no se pierde ni se pisa.
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/ }))
    await waitFor(() => expect(screen.getByRole('button', { name: /Siguiente/ })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Ver la versión final' }))
    expect(await screen.findByAltText(/Imagen final/)).toBeInTheDocument()
    expect(f.mock.calls.map((c) => (c as unknown as [string])[0])).toEqual(['/api/promociones/p1', '/api/promociones/p1/placa'])
    expect(cuerpoDe(f, 0)).toEqual({ revision: 5, lineaExtra: 'Hot Sale' })
    expect(cuerpoDe(f, 1)).toEqual({ revision: 6 })
  })

  it('"Ver la versión final" arma el PNG real, lo muestra y habilita aprobar', async () => {
    const f = vi.fn(async () => json({ url: 'https://x/final.png', hash: 'h', reutilizada: false, promocion: { ...elegida, revision: 6, placaLista: true, pasoActual: 5 } }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="revisar" promocion={elegida} escenas={[gen([escena({ esLaElegida: true })])]} />)
    expect(screen.queryByRole('link', { name: /Seguir a aprobar/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Ver la versión final' }))
    expect(await screen.findByAltText(/Imagen final/)).toHaveAttribute('src', 'https://x/final.png')
    expect((f.mock.calls[0] as unknown as [string])[0]).toBe('/api/promociones/p1/placa')
    expect(JSON.parse(String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toEqual({ revision: 5 })
    expect(screen.getByRole('link', { name: /Seguir a aprobar/ })).toHaveAttribute('href', '/promocionar/p1?paso=5')
  })

  it('un texto que no entra en el diseño se dice con el mensaje del servidor', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'El texto del modelo es muy largo para este diseño.' }, 422)))
    render(<PasoPlaca {...props} parteDeLaUrl="revisar" promocion={elegida} escenas={[gen([escena({ esLaElegida: true })])]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ver la versión final' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('muy largo para este diseño')
  })

  it('sin imagen elegida no hay versión final', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="revisar" promocion={conDiseno} />)
    expect(screen.getByRole('button', { name: 'Ver la versión final' })).toBeDisabled()
  })

  it('con la placa ya lista muestra la imagen final de entrada', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="revisar" promocion={{ ...elegida, placaLista: true, pasoActual: 5 }} placaUrl="https://x/final.png" escenas={[gen([escena({ esLaElegida: true })])]} />)
    expect(screen.getByAltText(/Imagen final/)).toHaveAttribute('src', 'https://x/final.png')
    expect(screen.getByRole('link', { name: /Seguir a aprobar/ })).toBeInTheDocument()
  })

  it('una promoción aprobada no se toca desde acá', () => {
    render(<PasoPlaca {...props} promocion={{ ...elegida, estado: 'aprobada' }} />)
    expect(screen.queryByRole('button', { name: 'Ver precio' })).toBeNull()
    expect(screen.getByText(/Está aprobada/)).toBeInTheDocument()
  })
})


describe('<PasoPlaca> · descripción del fondo (se guarda sola)', () => {
  it('es un textarea opcional de hasta 300 caracteres, con un ejemplo y un contador; no hay botón "Guardar"', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={conDiseno} />)
    const c = screen.getByLabelText('Descripción del fondo (opcional)')
    expect(c.tagName).toBe('TEXTAREA')
    expect(c).toHaveAttribute('maxlength', '300')
    expect(c).toHaveAttribute('placeholder', expect.stringMatching(/^Ej\.: /))
    expect(screen.getByText(/^0\/300/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Guardar/ })).toBeNull()
  })

  it('muestra la guardada y el contador la cuenta', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={{ ...conDiseno, fondoDescripcion: 'Calle de noche' }} />)
    expect(screen.getByLabelText('Descripción del fondo (opcional)')).toHaveValue('Calle de noche')
    expect(screen.getByText(/^14\/300/)).toBeInTheDocument()
  })

  it('se guarda sola al dejar de escribir (con la revisión que veía y sin espacios de sobra) y dice "Guardado"', async () => {
    const f = vi.fn(async () => json({ promocion: { ...conDiseno, fondo: 'escenario_urbano', revision: 6, fondoDescripcion: 'Atardecer en la ruta' }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" esperaGuardadoMs={5} promocion={{ ...conDiseno, fondo: 'escenario_urbano' }} />)
    fireEvent.change(screen.getByLabelText('Descripción del fondo (opcional)'), { target: { value: '  Atardecer en la ruta ' } })
    await waitFor(() => expect(f).toHaveBeenCalledTimes(1))
    expect(cuerpoDe(f)).toEqual({ revision: 5, fondoDescripcion: 'Atardecer en la ruta' })
    expect(await screen.findByText('Guardado')).toBeInTheDocument()
  })

  it('al salir del campo se guarda en el momento', async () => {
    const f = vi.fn(async () => json({ promocion: { ...conDiseno, fondo: 'escenario_urbano', revision: 6, fondoDescripcion: 'x' }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" esperaGuardadoMs={60_000} promocion={{ ...conDiseno, fondo: 'escenario_urbano' }} />)
    fireEvent.change(screen.getByLabelText('Descripción del fondo (opcional)'), { target: { value: 'x' } })
    expect(screen.getByText('Sin guardar…')).toBeInTheDocument()
    fireEvent.blur(screen.getByLabelText('Descripción del fondo (opcional)'))
    await waitFor(() => expect(f).toHaveBeenCalledTimes(1))
    expect(cuerpoDe(f)).toEqual({ revision: 5, fondoDescripcion: 'x' })
  })

  it('vaciarla la borra', async () => {
    const f = vi.fn(async () => json({ promocion: { ...conDiseno, revision: 6, fondoDescripcion: null }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={{ ...conDiseno, fondoDescripcion: 'Algo' }} />)
    fireEvent.change(screen.getByLabelText('Descripción del fondo (opcional)'), { target: { value: '' } })
    fireEvent.blur(screen.getByLabelText('Descripción del fondo (opcional)'))
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(cuerpoDe(f)).toEqual({ revision: 5, fondoDescripcion: null })
  })

  it('BUG H1: escribirla y tocar "Ver precio" sin guardar => primero se guarda y DESPUÉS se estima', async () => {
    const f = vi.fn(async (u: string) => {
      if (u === '/api/promociones/p1') return json({ promocion: { ...conDiseno, revision: 6, fondo: 'solo_descripcion', fondoDescripcion: 'foto de noche en puerto madero.' }, avisos: [] })
      return json(estimacion(), 201)
    })
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" esperaGuardadoMs={60_000} promocion={conDiseno} />)
    fireEvent.change(screen.getByLabelText('Descripción del fondo (opcional)'), { target: { value: 'foto de noche en puerto madero.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ver precio' }))
    await screen.findByRole('button', { name: /Confirmar ~US\$/ })
    expect(f.mock.calls.map((c) => (c as unknown as [string])[0])).toEqual(['/api/promociones/p1', '/api/generaciones'])
    expect(cuerpoDe(f, 0)).toEqual({ revision: 5, fondoDescripcion: 'foto de noche en puerto madero.', fondo: 'solo_descripcion' })
  })

  it('si no se puede guardar, NO se estima y se dice por qué', async () => {
    const f = vi.fn(async () => json({ error: 'Esta promoción cambió: recargá la pantalla.' }, 409))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" esperaGuardadoMs={60_000} promocion={conDiseno} />)
    fireEvent.change(screen.getByLabelText('Descripción del fondo (opcional)'), { target: { value: 'de noche' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ver precio' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Esta promoción cambió')
    expect(screen.getByRole('button', { name: 'Recargar' })).toBeInTheDocument()
    expect(f).toHaveBeenCalledTimes(1)
    expect(f.mock.calls.some((c) => (c as unknown as [string])[0] === '/api/generaciones')).toBe(false)
  })

  it('con el fondo por defecto (estudio), la primera descripción pasa el fondo a "Usar solo mi descripción" y lo avisa', async () => {
    const f = vi.fn(async () => json({ promocion: { ...conDiseno, revision: 6, fondo: 'solo_descripcion', fondoDescripcion: 'de noche' }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={conDiseno} />)
    fireEvent.change(screen.getByLabelText('Descripción del fondo (opcional)'), { target: { value: 'de noche' } })
    fireEvent.blur(screen.getByLabelText('Descripción del fondo (opcional)'))
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(cuerpoDe(f)).toEqual({ revision: 5, fondoDescripcion: 'de noche', fondo: 'solo_descripcion' })
    expect(await screen.findByRole('radio', { name: /Usar solo mi descripción/ })).toBeChecked()
    expect(screen.getByText(/el fondo pasó a "Usar solo mi descripción"/)).toBeInTheDocument()
  })

  it('dos guardados seguidos van en fila, cada uno con la revisión que devolvió el anterior (sin 409 propios)', async () => {
    let rev = 5
    const f = vi.fn(async (_u: string, init: RequestInit) => {
      rev++
      const c = JSON.parse(String(init.body))
      return json({ promocion: { ...conDiseno, fondo: c.fondo ?? 'escenario_ruta', revision: rev, ...(c.fondoDescripcion !== undefined ? { fondoDescripcion: c.fondoDescripcion } : {}) }, avisos: [] })
    })
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" esperaGuardadoMs={60_000} promocion={{ ...conDiseno, fondo: 'escenario_ruta' }} />)
    fireEvent.change(screen.getByLabelText('Descripción del fondo (opcional)'), { target: { value: 'de noche' } })
    fireEvent.blur(screen.getByLabelText('Descripción del fondo (opcional)'))
    fireEvent.click(screen.getByRole('radio', { name: /Escenario urbano/ }))
    await waitFor(() => expect(f).toHaveBeenCalledTimes(2))
    expect(cuerpoDe(f, 0)).toEqual({ revision: 5, fondoDescripcion: 'de noche' })
    expect(cuerpoDe(f, 1)).toEqual({ revision: 6, fondo: 'escenario_urbano' })
  })

  it('con un fondo armado y descripción, aclara que manda la descripción', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={{ ...conDiseno, fondo: 'escenario_urbano', fondoDescripcion: 'de noche' }} />)
    expect(screen.getByText(/manda lo que escribiste/)).toBeInTheDocument()
  })

  it('"Usar solo mi descripción" sin descripción ni inspiración: no deja ver el precio y explica qué falta', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={{ ...conDiseno, fondo: 'solo_descripcion' }} />)
    expect(screen.getByRole('button', { name: 'Ver precio' })).toBeDisabled()
    expect(screen.getByText(/tenés que escribir la descripción del fondo/)).toBeInTheDocument()
  })

  it('aclara que las reglas de la moto no se pueden cambiar y que conviene generar otra imagen', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={conDiseno} />)
    expect(screen.getByText(/La moto no se modifica/)).toBeInTheDocument()
  })

  it('un lector la ve deshabilitada y nunca guarda', async () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" esperaGuardadoMs={5} promocion={{ ...conDiseno, fondoDescripcion: 'x' }} puedeEditar={false} />)
    expect(screen.getByLabelText('Descripción del fondo (opcional)')).toBeDisabled()
    await new Promise((r) => setTimeout(r, 30))
    expect(f).not.toHaveBeenCalled()
  })
})

describe('<PasoPlaca> · qué se va a pedir y con qué se generó', () => {
  it('antes de estimar dice con qué se va a pedir la imagen (lo preseleccionado queda a la vista)', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={{ ...conDiseno, posicionMoto: 'izquierda', inspiracionFotoId: 'i1' }} inspiracion={{ id: 'i1', url: 'https://x/i1.jpg', borrada: false }} />)
    expect(screen.getByText('Se va a pedir con: Fondo: Fondo de estudio · Inspiración: sí · Moto: izquierda')).toBeInTheDocument()
  })

  it('después de "Listo. Costo real" muestra con qué se generó (lo que devolvió el servidor)', async () => {
    const usada = { fondo: 'solo_descripcion', descripcion: 'foto de noche en puerto madero.', conInspiracion: true, posicionMoto: 'izquierda' }
    const f = vi.fn(async (u: string) => {
      if (u === '/api/generaciones') return json(estimacion({ generacion: { ...estimacion().generacion, conInspiracion: true, escena: usada } }), 201)
      return json({ generacion: { id: 'g9', estado: 'ok', costoRealUsd: 0.08, costoEstimadoUsd: 0.09, error: null }, creativos: [] })
    })
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={{ ...conDiseno, fondo: 'solo_descripcion', fondoDescripcion: 'foto de noche en puerto madero.' }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ver precio' }))
    fireEvent.click(await screen.findByRole('button', { name: /Confirmar ~US\$/ }))
    expect(await screen.findByText(/Costo real/)).toBeInTheDocument()
    expect(screen.getByText('Se generó con: Fondo: tu descripción («foto de noche en puerto madero.») · Inspiración: sí · Moto: izquierda')).toBeInTheDocument()
  })
})

describe('<PasoPlaca> · titular y línea extra con contador', () => {
  const elegida = { ...conDiseno, escenaCreativoId: ID_ESCENA }
  const conEscena = <T extends object>(p: T) => ({ ...props, parteDeLaUrl: 'textos', ...p, escenas: [gen([escena({ esLaElegida: true })])] })

  it('el contador del titular y el de la línea extra siguen a dónde va el texto (40/60 arriba y abajo, 28/36 al costado)', () => {
    const { unmount } = render(<PasoPlaca {...conEscena({ promocion: elegida })} />)
    expect(screen.getByLabelText('Titular')).toHaveAttribute('maxlength', '40')
    expect(screen.getByLabelText('Línea extra (opcional)')).toHaveAttribute('maxlength', '60')
    expect(screen.getByText(/\/40 · /)).toBeInTheDocument()
    unmount()
    render(<PasoPlaca {...conEscena({ promocion: { ...elegida, plantilla: 'oferta_costado', posicionMoto: 'izquierda' } })} />)
    expect(screen.getByLabelText('Titular')).toHaveAttribute('maxlength', '28')
    expect(screen.getByLabelText('Línea extra (opcional)')).toHaveAttribute('maxlength', '36')
  })

  it('la línea extra se guarda sola, sin espacios de sobra, y no hay botón "Guardar línea extra"', async () => {
    const f = vi.fn(async () => json({ promocion: { ...elegida, revision: 6, lineaExtra: 'Hot Sale · Solo este fin de semana' }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...conEscena({ promocion: elegida })} />)
    expect(screen.queryByRole('button', { name: 'Guardar línea extra' })).toBeNull()
    fireEvent.change(screen.getByLabelText('Línea extra (opcional)'), { target: { value: ' Hot Sale · Solo este fin de semana ' } })
    expect(screen.getByText(/^36\/60/)).toBeInTheDocument()
    fireEvent.blur(screen.getByLabelText('Línea extra (opcional)'))
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(cuerpoDe(f)).toEqual({ revision: 5, lineaExtra: 'Hot Sale · Solo este fin de semana' })
  })

  it('vaciarla la borra', async () => {
    const f = vi.fn(async () => json({ promocion: { ...elegida, revision: 6, lineaExtra: null }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...conEscena({ promocion: { ...elegida, lineaExtra: 'Hot Sale' } })} />)
    fireEvent.change(screen.getByLabelText('Línea extra (opcional)'), { target: { value: '' } })
    fireEvent.blur(screen.getByLabelText('Línea extra (opcional)'))
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(cuerpoDe(f)).toEqual({ revision: 5, lineaExtra: null })
  })

  it('con emojis avisa, no la guarda y no deja armar la versión final', async () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...conEscena({ promocion: elegida })} />)
    fireEvent.change(screen.getByLabelText('Línea extra (opcional)'), { target: { value: 'Hot Sale 🔥' } })
    fireEvent.blur(screen.getByLabelText('Línea extra (opcional)'))
    expect(screen.getByText(/No puede llevar emojis/)).toBeInTheDocument()
    // No deja seguir en la parte y, aunque se salte a Revisar, tampoco arma la versión final.
    expect(screen.getByRole('button', { name: /Siguiente/ })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: /Revisar/ }))
    expect(await screen.findByRole('button', { name: 'Ver la versión final' })).toBeDisabled()
    await new Promise((r) => setTimeout(r, 10))
    expect(f).not.toHaveBeenCalled()
  })

  it('el error del servidor por un monto distinto al cargado se ve en castellano', async () => {
    const f = vi.fn(async () => json({ error: 'Revisá lo que cambiaste.', errores: ['La línea extra solo puede mostrar el precio que cargaste, no otros montos ($ 3.900.000).'] }, 400))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...conEscena({ promocion: elegida })} />)
    fireEvent.change(screen.getByLabelText('Línea extra (opcional)'), { target: { value: 'Hoy $ 3.900.000' } })
    fireEvent.blur(screen.getByLabelText('Línea extra (opcional)'))
    expect(await screen.findByRole('alert')).toHaveTextContent('solo puede mostrar el precio que cargaste')
  })

  it('la vista previa muestra en vivo lo que se escribe, antes de guardar', () => {
    render(<PasoPlaca {...conEscena({ promocion: elegida })} />)
    expect(screen.queryByText('Hot Sale · Solo este fin de semana')).toBeNull()
    fireEvent.change(screen.getByLabelText('Línea extra (opcional)'), { target: { value: 'Hot Sale · Solo este fin de semana' } })
    // en la vista previa grande y en las miniaturas de los estilos
    expect(screen.getAllByText('Hot Sale · Solo este fin de semana').length).toBeGreaterThan(0)
    fireEvent.change(screen.getByLabelText('Titular'), { target: { value: 'Llevátela hoy' } })
    expect(screen.getAllByText('Llevátela hoy').length).toBeGreaterThan(0)
  })

  it('un lector los ve deshabilitados', () => {
    render(<PasoPlaca {...conEscena({ promocion: elegida, puedeEditar: false })} />)
    expect(screen.getByLabelText('Línea extra (opcional)')).toBeDisabled()
    expect(screen.getByLabelText('Titular')).toBeDisabled()
  })
})

describe('<PasoPlaca> · foto de inspiración', () => {
  const insp = { id: 'i1', url: 'https://x/i1.jpg', borrada: false }
  const comprimirOk = vi.fn(async () => ({ ok: true as const, blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }), ancho: 1200, alto: 800 }))

  it('sin foto ofrece subir una (con el checkbox de derechos) y dice para qué sirve, en una línea', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={conDiseno} />)
    // La Copia fiel también deja subir una referencia: acá se mira solo el bloque "Foto de inspiración" de las opciones de imagen.
    const opciones = within(screen.getByTestId('opciones-imagen'))
    expect(opciones.getByText(/Una imagen de referencia para copiar el estilo, la luz y el ambiente/)).toBeInTheDocument()
    expect(opciones.getByLabelText(/Elegir una foto de inspiración/)).toBeInTheDocument()
    expect(opciones.getByLabelText(/Tengo derecho a usar esta foto/)).toBeInTheDocument()
  })

  it('al subirla se guarda en la promoción (inspiracionFotoId) con la revisión que veía', async () => {
    const f = vi.fn(async (u: string) => {
      if (u === '/api/fotos') return json({ foto: { id: 'i9', ancho: 1200, alto: 800, url: 'https://x/i9.jpg' } }, 201)
      return json({ promocion: { ...conDiseno, revision: 6, inspiracionFotoId: 'i9' }, avisos: [] })
    })
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={conDiseno} comprimirFoto={comprimirOk} />)
    const opciones = within(screen.getByTestId('opciones-imagen'))
    fireEvent.change(opciones.getByLabelText(/Elegir una foto de inspiración/), { target: { files: [new File([new Uint8Array([9])], 'a.jpg', { type: 'image/jpeg' })] } })
    fireEvent.click(opciones.getByLabelText(/Tengo derecho a usar esta foto/))
    fireEvent.click(opciones.getByRole('button', { name: 'Subir' }))
    await waitFor(() => expect(f.mock.calls.some((c) => (c as unknown as [string])[0] === '/api/promociones/p1')).toBe(true))
    expect(((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as FormData).get('uso')).toBe('inspiracion')
    const patch = f.mock.calls.find((c) => (c as unknown as [string])[0] === '/api/promociones/p1') as unknown as [string, RequestInit]
    expect(JSON.parse(String(patch[1].body))).toEqual({ revision: 5, inspiracionFotoId: 'i9' })
  })

  it('con foto la muestra (miniatura) y deja quitarla', async () => {
    const f = vi.fn(async () => json({ promocion: { ...conDiseno, revision: 6, inspiracionFotoId: null }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={{ ...conDiseno, inspiracionFotoId: 'i1' }} inspiracion={insp} />)
    expect(screen.getByAltText('Foto de inspiración')).toHaveAttribute('src', 'https://x/i1.jpg')
    expect(screen.queryByLabelText(/Elegir una foto de inspiración/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Quitar la foto de inspiración' }))
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(cuerpoDe(f)).toEqual({ revision: 5, inspiracionFotoId: null })
  })

  it('una inspiración borrada se avisa y se puede sacar', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={{ ...conDiseno, inspiracionFotoId: 'i1' }} inspiracion={{ id: 'i1', url: null, borrada: true }} />)
    expect(screen.getByText(/La foto de inspiración se borró/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Quitar la foto de inspiración' })).toBeInTheDocument()
  })

  it('un lector la ve pero no puede subir ni quitar', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={{ ...conDiseno, inspiracionFotoId: 'i1' }} inspiracion={insp} puedeEditar={false} />)
    expect(screen.getByAltText('Foto de inspiración')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Quitar la foto de inspiración' })).toBeNull()
  })

  it('el precio avisa que incluye la inspiración, y es el que devuelve el servidor (Confirmar US$ X)', async () => {
    const f = vi.fn(async () => json(estimacion({ generacion: { id: 'g9', motor: 'gemini-nano-banana-2.1', cantidad: 2, aspecto: '4:5', porImagenUsd: 0.045, listaUsd: 0.0672, costoEstimadoUsd: 0.0934, venceEn: '2026-10-25T13:00:00Z', origen: 'promocion', conInspiracion: true } }), 201))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={{ ...conDiseno, inspiracionFotoId: 'i1' }} inspiracion={insp} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ver precio' }))
    expect(await screen.findByRole('button', { name: 'Confirmar ~US$ 0,10' })).toBeInTheDocument()
    expect(screen.getByText(/Incluye la foto de inspiración/)).toBeInTheDocument()
  })
})

describe('<PasoPlaca> · la pieza de una tanda no vuelve a pedir la imagen', () => {
  const hija = { ...conDiseno, tandaId: 'T1', fondo: 'solo_descripcion', inspiracionFotoId: 'i1', escenaCreativoId: ID_ESCENA }
  const insp = { id: 'i1', url: 'https://x/insp.jpg', borrada: false }

  it('no muestra el bloque de generar ni Ver precio, y manda a la tanda', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={hija} inspiracion={insp} escenas={[gen()]} />)
    expect(screen.queryByRole('button', { name: 'Ver precio' })).not.toBeInTheDocument()
    expect(screen.queryByTestId('opciones-imagen')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /generar otra en la tanda/ })).toHaveAttribute('href', '/promocionar/tanda/T1')
    expect(screen.getByAltText('Foto de inspiración usada')).toHaveAttribute('src', 'https://x/insp.jpg')
  })

  it('deja elegir la imagen de su moto y marca la que ya está en uso', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={hija} inspiracion={insp} escenas={[gen()]} />)
    expect(screen.getByRole('radio', { name: 'Usar esta imagen · Gratis' })).toBeChecked()
    expect(screen.getByText('En uso')).toBeInTheDocument()
  })

  it('una promoción suelta sigue mostrando el bloque para generar', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={conDiseno} />)
    expect(screen.getByRole('button', { name: 'Ver precio' })).toBeInTheDocument()
    expect(screen.queryByTestId('imagen-de-la-tanda')).not.toBeInTheDocument()
  })
})

describe('<PasoPlaca> · vista previa fija', () => {
  it('con una imagen elegida, la placa en vivo está en la columna fija, una sola vez', () => {
    render(<PasoPlaca {...props} escenas={[gen()]} promocion={{ ...conDiseno, escenaCreativoId: ID_ESCENA }} />)
    const previa = screen.getByRole('complementary', { name: 'Vista previa' })
    expect(within(previa).getAllByRole('img', { name: /Vista previa de la imagen/ })).toHaveLength(1)
    expect(screen.getAllByRole('img', { name: /Vista previa de la imagen/ })).toHaveLength(1)
  })

  it('sin imagen elegida, la columna fija explica qué falta', () => {
    render(<PasoPlaca {...props} promocion={conDiseno} />)
    expect(within(screen.getByRole('complementary', { name: 'Vista previa' })).getByText(/Elegí una imagen/)).toBeInTheDocument()
  })
})

describe('<PasoPlaca> · plantillas de diseño (ADR-038)', () => {
  const enImpactante = { ...base, plantilla: 'impactante_textura', fondo: 'estudio_oscuro', posicionMoto: 'centro' as const }

  it('elegir la plantilla pone la moto al centro y el fondo sugerido, sin pedir ninguna imagen', async () => {
    const f = vi.fn(async () => json({ promocion: { ...enImpactante, revision: 6 }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="diseno" />)
    fireEvent.click(screen.getByRole('radio', { name: /Impactante/ }))
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(cuerpoDe(f)).toEqual({ revision: 5, plantilla: 'impactante_textura', fondo: 'estudio_oscuro', posicionMoto: 'centro' })
    expect((f.mock.calls as unknown[][]).every((c) => !String(c[0]).startsWith('/api/generaciones'))).toBe(true)
  })

  it('en la editorial, el número grande y la lista se guardan al salir del campo (gratis)', async () => {
    const f = vi.fn(async () => json({ promocion: { ...base, plantilla: 'editorial', fondo: 'estudio_crema', revision: 6 }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="textos" promocion={{ ...base, plantilla: 'editorial', fondo: 'estudio_crema' }} />)
    fireEvent.change(screen.getByLabelText(/Número grande/), { target: { value: '251' } })
    fireEvent.blur(screen.getByLabelText(/Número grande/))
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(cuerpoDe(f)).toEqual({ revision: 5, diseno: { numero: '251' } })
  })

  it('el selector lista Impactante y Deportiva', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="diseno" />)
    const g = screen.getByRole('radiogroup', { name: 'Plantillas de diseño' })
    expect(within(g).getByRole('radio', { name: /Impactante/ })).toBeInTheDocument()
    expect(within(g).getByRole('radio', { name: /Deportiva/ })).toBeInTheDocument()
    expect(within(g).getByRole('radio', { name: /Editorial/ })).toBeInTheDocument()
  })

  it('cambiar el acento guarda el diseño y NO llama a estimación ni confirmación (no cuesta nada)', async () => {
    const f = vi.fn(async () => json({ promocion: { ...enImpactante, revision: 6, diseno: { acento: 'rojo' } }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="textos" promocion={enImpactante} />)
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Color de acento' })).getByRole('radio', { name: /Rojo/ }))
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(cuerpoDe(f)).toEqual({ revision: 5, diseno: { acento: 'rojo' } })
    expect((f.mock.calls as unknown[][]).map((c) => String(c[0]))).toEqual([expect.stringMatching(/\/api\/promociones\//)])
  })

  it('el lector no ve los ajustes', () => {
    render(<PasoPlaca {...props} promocion={enImpactante} puedeEditar={false} />)
    expect(screen.queryByTestId('ajustes-diseno')).not.toBeInTheDocument()
  })

  it('un error de validación del servidor se muestra', async () => {
    const f = vi.fn(async () => json({ error: 'Revisá lo que cambiaste.', errores: ['"condicion.destacado": Los montos van solo en el precio.'] }, 400))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="textos" promocion={enImpactante} />)
    fireEvent.change(screen.getByLabelText('Destacado'), { target: { value: '$ 500.000' } })
    fireEvent.blur(screen.getByLabelText('Destacado'))
    expect(await screen.findByText(/Los montos van solo en el precio/)).toBeInTheDocument()
  })
})

describe('<PasoPlaca> · letra, inclinación y variación (gratis, mismo camino de guardado)', () => {
  const enImpactante = { ...base, plantilla: 'impactante_textura', fondo: 'estudio_oscuro', posicionMoto: 'centro' as const }
  const soloGuardado = (f: ReturnType<typeof vi.fn>) => expect((f.mock.calls as unknown[][]).map((c) => String(c[0]))).toEqual([expect.stringMatching(/\/api\/promociones\//)])

  it('elegir una fuente solo guarda el diseño: no estima, no confirma ni regenera nada', async () => {
    const f = vi.fn(async () => json({ promocion: { ...enImpactante, revision: 6, diseno: { fuentes: { modelo: 'bebas-neue' } } }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="textos" promocion={enImpactante} />)
    fireEvent.click(screen.getByRole('button', { name: /Fuente del modelo/ }))
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Fuente del modelo' })).getByRole('radio', { name: /Bebas Neue/ }))
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(cuerpoDe(f)).toEqual({ revision: 5, diseno: { fuentes: { modelo: 'bebas-neue' } } })
    soloGuardado(f)
  })

  it('cada opción del selector se muestra con SU fuente, y la frase no ofrece las que no tienen minúsculas', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="textos" promocion={enImpactante} />)
    fireEvent.click(screen.getByRole('button', { name: /Fuente de la frase/ }))
    const g = screen.getByRole('radiogroup', { name: 'Fuente de la frase' })
    expect(within(g).getByText('Pacifico').style.fontFamily).toContain('Pacifico')
    expect(within(g).queryByText('Bebas Neue')).not.toBeInTheDocument()
  })

  it('inclinar un texto guarda solo esa inclinación (gratis)', async () => {
    const f = vi.fn(async () => json({ promocion: { ...enImpactante, revision: 6, diseno: { inclinacion: { precio: 5 } } }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="textos" promocion={enImpactante} />)
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Inclinación del precio' })).getByRole('radio', { name: '+5°' }))
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(cuerpoDe(f)).toEqual({ revision: 5, diseno: { inclinacion: { precio: 5 } } })
    soloGuardado(f)
  })

  it('"Otra variación" avanza 1 → 2 → 3 y guarda por el mismo camino gratis', async () => {
    const f = vi.fn(async () => json({ promocion: { ...enImpactante, revision: 6, diseno: { variacion: 1 } }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="textos" promocion={enImpactante} />)
    fireEvent.click(screen.getByRole('button', { name: /Otra variación \(1 de 3\)/ }))
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(cuerpoDe(f)).toEqual({ revision: 5, diseno: { variacion: 1 } })
    soloGuardado(f)
  })

  it('después de la última vuelve a la primera', async () => {
    const f = vi.fn(async () => json({ promocion: { ...enImpactante, revision: 6, diseno: { variacion: 0 } }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="textos" promocion={{ ...enImpactante, diseno: { variacion: 2 } }} />)
    fireEvent.click(screen.getByRole('button', { name: /Otra variación \(3 de 3\)/ }))
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(cuerpoDe(f)).toEqual({ revision: 5, diseno: { variacion: 0 } })
  })

  it('un doble click en "Otra variación" no duplica el guardado', async () => {
    let soltar: (r: Response) => void = () => {}
    const f = vi.fn(() => new Promise<Response>((r) => (soltar = r)))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="textos" promocion={enImpactante} />)
    const b = screen.getByRole('button', { name: /Otra variación/ })
    fireEvent.click(b)
    await waitFor(() => expect(f).toHaveBeenCalledTimes(1))
    fireEvent.click(b)
    expect(f).toHaveBeenCalledTimes(1)
    soltar(json({ promocion: { ...enImpactante, revision: 6, diseno: { variacion: 1 } }, avisos: [] }))
    await waitFor(() => expect(screen.getByRole('button', { name: /Otra variación/ })).toBeEnabled())
  })

  it('el lector no ve ninguno de estos controles', () => {
    render(<PasoPlaca {...props} promocion={enImpactante} puedeEditar={false} />)
    expect(screen.queryByTestId('letra-y-forma')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Otra variación/ })).not.toBeInTheDocument()
  })
})

describe('<PasoPlaca> · pasar a una plantilla de diseño no borra la condición por defecto', () => {
  it('después de elegir la plantilla, esperar el guardado automático no manda un diseno vacío', async () => {
    const f = vi.fn(async () => json({ promocion: { ...base, plantilla: 'impactante_textura', fondo: 'estudio_oscuro', revision: 6 }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="diseno" esperaGuardadoMs={20} />)
    fireEvent.click(screen.getByRole('radio', { name: /Impactante/ }))
    await waitFor(() => expect(f).toHaveBeenCalledTimes(1))
    fireEvent.click(screen.getByRole('button', { name: /Textos/ }))
    await waitFor(() => expect(screen.getByLabelText('Destacado')).toHaveValue('SIN INTERÉS'))
    await new Promise((r) => setTimeout(r, 120))
    expect(f).toHaveBeenCalledTimes(1)
  })
})

describe('<PasoPlaca> · modo de la foto de inspiración', () => {
  const conInspiracion = { ...conDiseno, inspiracionFotoId: 'i1' }
  const insp = { id: 'i1', url: 'https://x/i1.jpg', borrada: false }

  it("elegir 'Diseño completo' lo guarda en la promoción (gratis: no estima ni confirma nada)", async () => {
    const f = vi.fn(async () => json({ promocion: { ...conInspiracion, revision: 6, inspiracionModo: 'diseno' }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={conInspiracion} inspiracion={insp} />)
    expect(within(screen.getByRole('radiogroup', { name: 'Qué tomar de la foto de inspiración' })).getByRole('radio', { name: /Solo fondo y ambiente/ })).toBeChecked()
    fireEvent.click(screen.getByRole('radio', { name: /Diseño completo/ }))
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(cuerpoDe(f)).toEqual({ revision: 5, inspiracionModo: 'diseno' })
    expect((f.mock.calls as unknown[][]).every((c) => !String(c[0]).startsWith('/api/generaciones'))).toBe(true)
  })

  it('sin foto de inspiración no hay opción de modo', () => {
    render(<PasoPlaca {...props} promocion={conDiseno} />)
    expect(screen.queryByRole('radiogroup', { name: 'Qué tomar de la foto de inspiración' })).not.toBeInTheDocument()
  })
})

describe('<PasoPlaca> · aviso de fondo de la plantilla de diseño', () => {
  const genConFondo = (fondo?: string) => {
    const g = gen([escena({ esLaElegida: true, elegida: true })])
    return [{ ...g, generacion: { ...g.generacion, ...(fondo ? { fondo } : {}) } }] as DetallePromocion['escenas']
  }
  const editorialConEscena = { ...base, plantilla: 'editorial', fondo: 'estudio_azul', posicionMoto: 'centro' as const, escenaCreativoId: ID_ESCENA }

  it('si la imagen se hizo con otro fondo, avisa cuál le queda mejor y cuánto sale otra (sin gastar nada)', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={editorialConEscena} escenas={genConFondo('estudio_azul')} />)
    const aviso = screen.getByTestId('aviso-fondo')
    expect(aviso).toHaveTextContent(/Esta plantilla queda mejor con Estudio crema/)
    expect(aviso).toHaveTextContent(/\(~US\$ 0,\d\d\)/) // el tope informativo de 2 variantes
    expect(aviso).toHaveTextContent(/seguir con la actual/)
  })

  it('el botón elige ese fondo (un PATCH gratis) y NO estima ni confirma: el gasto sigue pasando por "Ver precio"', async () => {
    const f = vi.fn(async () => json({ promocion: { ...editorialConEscena, fondo: 'estudio_crema', revision: 6 }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={editorialConEscena} escenas={genConFondo('estudio_azul')} />)
    fireEvent.click(within(screen.getByTestId('aviso-fondo')).getByRole('button', { name: /Elegir ese fondo/ }))
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(cuerpoDe(f)).toEqual({ revision: 5, fondo: 'estudio_crema' })
    expect((f.mock.calls as unknown[][]).every((c) => !String(c[0]).startsWith('/api/generaciones'))).toBe(true)
  })

  it('si ese fondo ya está elegido, no repite el botón: manda a "Ver precio"', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={{ ...editorialConEscena, fondo: 'estudio_crema' }} escenas={genConFondo('estudio_azul')} />)
    const aviso = screen.getByTestId('aviso-fondo')
    expect(within(aviso).queryByRole('button')).not.toBeInTheDocument()
    expect(aviso).toHaveTextContent(/Ver precio/)
  })

  it('no avisa si la imagen ya tiene el fondo de la plantilla, si no se sabe con cuál se hizo, o si la plantilla es clásica', () => {
    for (const [promocion, escenas] of [
      [editorialConEscena, genConFondo('estudio_crema')],
      [editorialConEscena, genConFondo()],
      [{ ...editorialConEscena, plantilla: 'oferta_abajo' }, genConFondo('estudio_azul')],
    ] as const) {
      const { unmount } = render(<PasoPlaca {...props} promocion={promocion} escenas={escenas as DetallePromocion['escenas']} />)
      expect(screen.queryByTestId('aviso-fondo')).not.toBeInTheDocument()
      unmount()
    }
  })

  it('el lector ve el aviso pero no el botón', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" puedeEditar={false} promocion={editorialConEscena} escenas={genConFondo('estudio_azul')} />)
    expect(screen.getByTestId('aviso-fondo')).toBeInTheDocument()
    expect(within(screen.getByTestId('aviso-fondo')).queryByRole('button')).not.toBeInTheDocument()
  })

  it('cambiar de plantilla CON una imagen hecha no toca el fondo elegido (queda lo que la imagen tiene) ', async () => {
    const f = vi.fn(async () => json({ promocion: { ...editorialConEscena, plantilla: 'impactante_textura', revision: 6 }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="diseno" promocion={editorialConEscena} escenas={genConFondo('estudio_azul')} />)
    fireEvent.click(screen.getByRole('radio', { name: /Impactante/ }))
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(cuerpoDe(f)).toEqual({ revision: 5, plantilla: 'impactante_textura', posicionMoto: 'centro' })
  })
})

describe('<PasoPlaca> · una sola placa a la vista y el resumen al día', () => {
  const lista = { ...base, plantilla: 'impactante_textura', fondo: 'estudio_oscuro', escenaCreativoId: ID_ESCENA, posicionMoto: 'centro' as const, placaLista: true, pasoActual: 5 }
  const escenas = () => [gen([escena({ esLaElegida: true })])]

  it('con la final al día se ve SOLO la final (no la vista previa repetida)', () => {
    render(<PasoPlaca {...props} promocion={lista} placaUrl="https://x/final.png" escenas={escenas()} />)
    const lateral = within(screen.getByRole('complementary', { name: 'Vista previa' }))
    expect(lateral.getByAltText(/Imagen final/)).toHaveAttribute('src', 'https://x/final.png')
    expect(lateral.queryByRole('img', { name: /Vista previa/ })).not.toBeInTheDocument()
    expect(lateral.queryByRole('button', { name: /Ampliar la vista previa/ })).not.toBeInTheDocument()
  })

  it('sin la final se ve SOLO la vista previa viva', () => {
    render(<PasoPlaca {...props} promocion={{ ...lista, placaLista: false }} placaUrl={null} escenas={escenas()} />)
    const lateral = within(screen.getByRole('complementary', { name: 'Vista previa' }))
    expect(lateral.getByRole('img', { name: /Vista previa/ })).toBeInTheDocument()
    expect(lateral.queryByAltText(/Imagen final/)).not.toBeInTheDocument()
  })

  it('al escribir algo todavía sin guardar, la vista previa vuelve (la final ya no es lo que ves)', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="textos" esperaGuardadoMs={60_000} promocion={lista} placaUrl="https://x/final.png" escenas={escenas()} />)
    fireEvent.change(screen.getByLabelText('Destacado'), { target: { value: 'SIN INTERÉS' } })
    fireEvent.change(screen.getByLabelText('Destacado'), { target: { value: 'OFERTA' } })
    const lateral = within(screen.getByRole('complementary', { name: 'Vista previa' }))
    expect(lateral.getByRole('img', { name: /Vista previa/ })).toBeInTheDocument()
    expect(lateral.queryByAltText(/Imagen final/)).not.toBeInTheDocument()
  })

  it('"Ya estaba armada: no cambió nada" ya no se dice: la final que ya tenía los cambios lo explica', async () => {
    const f = vi.fn(async () => json({ url: 'https://x/final.png', hash: 'h', reutilizada: true, promocion: { ...lista, revision: 6 } }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="revisar" promocion={lista} placaUrl="https://x/final.png" escenas={escenas()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ver la versión final' }))
    expect(await screen.findByText('Lista: la imagen final ya tenía estos cambios.')).toBeInTheDocument()
    expect(screen.queryByText(/Ya estaba armada/)).not.toBeInTheDocument()
  })

  it('al armar la versión final y al guardar un cambio se vuelve a leer lo que dibuja el servidor (el resumen de los otros pasos)', async () => {
    const f = vi.fn(async (u: string) => (u.endsWith('/placa') ? json({ url: 'https://x/final.png', hash: 'h', reutilizada: false, promocion: { ...lista, revision: 7 } }) : json({ promocion: { ...lista, placaLista: false, revision: 6 }, avisos: [] })))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="textos" promocion={{ ...lista, placaLista: false }} escenas={escenas()} />)
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Color de acento' })).getByRole('radio', { name: /Rojo/ }))
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1))
    fireEvent.click(screen.getByRole('button', { name: /Revisar/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Ver la versión final' }))
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(2))
  })
})

describe('<PasoPlaca> · "Diseño completo" con una plantilla clásica', () => {
  const conInspiracion = { ...conDiseno, inspiracionFotoId: 'i1', inspiracionModo: 'diseno' as const }
  const insp = { id: 'i1', url: 'https://x/i1.jpg', borrada: false }

  it('avisa y el botón guarda la Impactante (gratis, sin llamar a estimación)', async () => {
    const f = vi.fn(async () => json({ promocion: { ...conInspiracion, plantilla: 'impactante_textura', fondo: 'estudio_oscuro', posicionMoto: 'centro', revision: 6 }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="diseno" promocion={conInspiracion} inspiracion={insp} />)
    fireEvent.click(screen.getByRole('button', { name: 'Usar plantilla Impactante' }))
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(cuerpoDe(f)).toMatchObject({ plantilla: 'impactante_textura' })
    expect((f.mock.calls as unknown[][]).every((c) => !String(c[0]).startsWith('/api/generaciones'))).toBe(true)
  })

  it('no aparece en modo ambiente ni con una plantilla de diseño, y no cambia nada solo', () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    const { rerender } = render(<PasoPlaca {...props} promocion={{ ...conInspiracion, inspiracionModo: 'ambiente' }} inspiracion={insp} />)
    expect(screen.queryByRole('button', { name: 'Usar plantilla Impactante' })).not.toBeInTheDocument()
    rerender(<PasoPlaca {...props} promocion={{ ...conInspiracion, plantilla: 'impactante_textura', posicionMoto: 'centro' }} inspiracion={insp} />)
    expect(screen.queryByRole('button', { name: 'Usar plantilla Impactante' })).not.toBeInTheDocument()
    expect(f).not.toHaveBeenCalled()
  })
})

describe('<PasoPlaca> · "Como tu referencia" ya no se ofrece (ADR-040)', () => {
  const conInspiracion = { ...conDiseno, inspiracionFotoId: 'i1', inspiracionModo: 'diseno' as const }
  const insp = { id: 'i1', url: 'https://x/i1.jpg', borrada: false }
  const lecturaLista = { id: 'l1', estado: 'lista' as const, motivo: null, fallback: null, avisos: [], plantilla: plantillaDePrueba() }

  it('con una foto en "Diseño completo" ya no se ofrece leerla: ni botón de lectura ni la tarjeta', () => {
    render(<PasoPlaca {...props} promocion={conInspiracion} inspiracion={insp} />)
    expect(screen.queryByRole('button', { name: /Leer el diseño/ })).toBeNull()
    expect(screen.queryByTestId('tarjeta-referencia')).toBeNull()
    expect(screen.queryByRole('radio', { name: /Como tu referencia/ })).toBeNull()
  })

  it('la nota de "Diseño completo" apunta a la Copia fiel', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="diseno" promocion={conInspiracion} inspiracion={insp} />)
    expect(screen.getByRole('button', { name: /Ir a ‘Copia fiel’/ })).toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent(/Copia fiel de tu referencia/)
  })

  it('una promoción que YA usa "Como tu referencia" sigue andando: su opción tildada y la vista previa gratis con la escena', () => {
    const promo = { ...conInspiracion, plantilla: 'referencia', referenciaDisenoId: 'l1', referencia: lecturaLista, escenaCreativoId: ID_ESCENA }
    const { container } = render(<PasoPlaca {...props} parteDeLaUrl="diseno" promocion={promo} inspiracion={insp} escenas={[gen([escena({ esLaElegida: true, elegida: true })])]} />)
    expect(screen.getByRole('radio', { name: /Como tu referencia/ })).toBeChecked()
    expect(screen.getByRole('img', { name: /Vista previa de la imagen: TRK 502/ })).toBeInTheDocument()
    expect(container.textContent).toContain('$ 4.500.000')
  })

  it('con la lectura lista la vista previa se ve ANTES de generar la imagen, sin ninguna estimación', () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    const promo = { ...conInspiracion, plantilla: 'referencia', referenciaDisenoId: 'l1', referencia: lecturaLista }
    render(<PasoPlaca {...props} promocion={promo} inspiracion={insp} escenas={[]} />)
    expect(screen.getByRole('img', { name: /Vista previa de la imagen: TRK 502/ })).toBeInTheDocument()
    expect(f).not.toHaveBeenCalled()
  })

  it('el lector ve su opción deshabilitada y ningún control de lectura', () => {
    render(<PasoPlaca {...props} promocion={{ ...conInspiracion, plantilla: 'referencia', referenciaDisenoId: 'l1', referencia: lecturaLista }} inspiracion={insp} puedeEditar={false} />)
    expect(screen.queryByRole('button', { name: /Leer el diseño/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Usar la inspiración/ })).toBeNull()
  })
})

describe('<PasoPlaca> · copia fiel (ADR-040)', () => {
  const copia = { ...base, plantilla: 'copia_fiel', fondo: null, inspiracionFotoId: 'i1', inspiracionModo: 'diseno' as const }
  const insp = { id: 'i1', url: 'https://x/i1.jpg', borrada: false }
  const ver = (o: Record<string, unknown> = {}) => ({ id: 'v1', estado: 'ok' as const, diferencias: [], avisos: [], puedeReverificar: false, costoReverificarUsd: null, ...o })
  const genCopia = (creativos: unknown[], o: Record<string, unknown> = {}) => ({
    generacion: { id: 'g1', estado: 'ok', motor: 'gemini-3-pro-image', cantidad: 2, costoEstimadoUsd: 0.47, costoRealUsd: 0.4, error: null, creadoEn: '2026-11-18T12:00:00+00:00', interrumpida: false, edicion: 'promocion', copiaFiel: true, aspecto: '4:5', textosVigentes: true, ...o },
    creativos,
  }) as unknown as DetallePromocion['escenas'][number]
  const cre = (id: string, verificacion?: unknown, o: Record<string, unknown> = {}) => ({ ...escena({ id, ...o }), ...(verificacion ? { verificacion } : {}) })
  const estimacionCopia = (o: Record<string, unknown> = {}) => estimacion({ generacion: { id: 'g9', motor: 'gemini-3-pro-image', cantidad: 2, aspecto: '4:5', porImagenUsd: 0.134, listaUsd: 0.268, costoEstimadoUsd: 0.47448, venceEn: '2026-11-18T13:00:00Z', origen: 'promocion', copiaFiel: true, verificacionUsd: 0.05 }, ...o })

  it('la primera tarjeta de "Plantillas de diseño" es la Copia fiel; sin referencia deja elegir una ya subida con UN guardado', async () => {
    const f = vi.fn(async () => json({ promocion: { ...copia, revision: 6, inspiracionFotoId: 'i9' }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="diseno" promocion={base} inspiraciones={[{ id: 'i9', url: 'https://x/i9.jpg', creadoEn: '2026-11-10T10:00:00Z' }]} />)
    const grupo = screen.getByRole('radiogroup', { name: 'Plantillas de diseño' })
    expect(within(grupo).getAllByRole('radio')[0]).toHaveAccessibleName(/Copia fiel de tu referencia/)
    fireEvent.click(within(screen.getByTestId('tarjeta-copia-fiel')).getByRole('button', { name: /Usar la inspiración subida el 2026-11-10/ }))
    await waitFor(() => expect(f).toHaveBeenCalledTimes(1))
    expect(cuerpoDe(f)).toEqual({ revision: 5, plantilla: 'copia_fiel', inspiracionModo: 'diseno', inspiracionFotoId: 'i9' })
    expect((f.mock.calls as unknown[][]).every((c) => !String(c[0]).startsWith('/api/generaciones'))).toBe(true)
  })

  it('con la referencia ya puesta, elegirla guarda la plantilla (gratis), sin tocar la foto', async () => {
    const f = vi.fn(async () => json({ promocion: { ...copia, revision: 6 }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="diseno" promocion={{ ...base, inspiracionFotoId: 'i1', inspiracionModo: 'diseno' as const }} inspiracion={insp} />)
    fireEvent.click(screen.getByRole('radio', { name: /Copia fiel de tu referencia/ }))
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(cuerpoDe(f)).toEqual({ revision: 5, plantilla: 'copia_fiel', inspiracionModo: 'diseno' })
  })

  it('con la copia fiel se ocultan estilo, posiciones, ajustes de diseño, fondo y texto de la placa; aparecen los textos que escribe la IA', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="textos" promocion={copia} inspiracion={insp} />)
    expect(screen.getByTestId('textos-copia')).toBeInTheDocument()
    expect(screen.queryByRole('radiogroup', { name: 'Estilo' })).toBeNull()
    expect(screen.queryByRole('radiogroup', { name: 'Dónde va el texto' })).toBeNull()
    expect(screen.queryByRole('radiogroup', { name: 'Dónde va la moto' })).toBeNull()
    expect(screen.queryByTestId('ajustes-diseno')).toBeNull()
    expect(screen.queryByText('Texto de la placa')).toBeNull()
    expect(screen.queryByLabelText(/Descripción del fondo/)).toBeNull()
    expect(screen.queryByRole('radiogroup', { name: 'Color de acento' })).toBeNull()
    expect(screen.getByTestId('linea-pedida')).toHaveTextContent('TRK 502')
    expect(screen.getByTestId('linea-pedida')).toHaveTextContent('$ 4.500.000')
  })

  it('solo se elige motor y variantes; Gemini 3 Pro viene elegido y Nano Banana avisa que escribe peor', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={copia} inspiracion={insp} />)
    expect(screen.getByRole('radio', { name: /Gemini 3 Pro Image/ })).toBeChecked()
    expect(screen.getByText(/Escribe mejor los textos/)).toBeInTheDocument()
    expect(screen.getByText(/escribe peor: puede que tengas que generar otra/)).toBeInTheDocument()
    expect(screen.getByLabelText('Variantes')).toBeInTheDocument()
    expect(screen.queryByRole('radiogroup', { name: /Qué tomar de la foto de inspiración/ })).toBeNull()
  })

  it('"Ver precio" estima con Pro por defecto, muestra imágenes + revisión y NO gasta hasta "Confirmar"', async () => {
    const f = vi.fn(async (u: string) => (u === '/api/generaciones' ? json(estimacionCopia()) : json({})))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={copia} inspiracion={insp} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ver precio' }))
    expect(await screen.findByText(/revisión de textos/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirmar ~US$ 0,48' })).toBeInTheDocument()
    expect(cuerpoDe(f, 0)).toMatchObject({ promocionId: 'p1', motor: 'gemini-3-pro-image', cantidad: 2 })
    expect((f.mock.calls as unknown[][]).some((c) => String(c[0]).includes('/confirmar'))).toBe(false)
  })

  it('sin la foto de referencia no se puede estimar', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={{ ...copia, inspiracionFotoId: null }} />)
    expect(screen.getByRole('button', { name: 'Ver precio' })).toBeDisabled()
    expect(screen.getByText('Primero elegí la foto de tu referencia.')).toBeInTheDocument()
  })

  it('una variante con diferencias muestra qué no coincide y NO se puede usar', () => {
    const v = ver({ estado: 'difiere', diferencias: [{ campo: 'precio', motivo: 'distinto', esperado: '$ 4.500.000', leido: '$ 4.500.00' }] })
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={copia} inspiracion={insp} escenas={[genCopia([cre('c1', v), cre('c2', ver())])]} />)
    expect(screen.getByText('Precio: dice «$ 4.500.00», tenía que decir «$ 4.500.000»')).toBeInTheDocument()
    const radios = screen.getAllByRole('radio', { name: /no se puede usar|Usar esta imagen/i })
    expect(radios[0]).toBeDisabled()
    expect(radios[1]).toBeEnabled()
  })

  it('una variante revisada (ok) se puede usar: guarda la escena (gratis)', async () => {
    const f = vi.fn(async () => json({ promocion: { ...copia, revision: 6, escenaCreativoId: 'c2' }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={copia} inspiracion={insp} escenas={[genCopia([cre('c2', ver())])]} />)
    expect(screen.getByText('✓ Textos revisados')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: /Usar esta imagen/ }))
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(cuerpoDe(f)).toEqual({ revision: 5, escenaCreativoId: 'c2' })
  })

  it('una variante sin revisar o con la revisión en error no se puede usar; "Revisar de nuevo" pide confirmar y manda UN pedido con el precio visto', async () => {
    const f = vi.fn(async () => json({ verificacion: ver(), costoUsd: 0.02 }))
    vi.stubGlobal('fetch', f)
    const v = ver({ estado: 'error', puedeReverificar: true, costoReverificarUsd: 0.05 })
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={copia} inspiracion={insp} escenas={[genCopia([cre('c1', v), cre('c2')])]} />)
    const radios = screen.getAllByRole('radio', { name: /no se puede usar/i })
    expect(radios).toHaveLength(2)
    for (const r of radios) expect(r).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Revisar de nuevo · ~US$ 0,05' }))
    expect(f).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar ~US$ 0,05' }))
    await waitFor(() => expect(f).toHaveBeenCalledTimes(1))
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/creativos/c1/verificacion')
    expect(JSON.parse(String(init.body))).toEqual({ aceptadoUsd: 0.05 })
    expect(router.refresh).toHaveBeenCalled()
  })

  it('sin imagen la vista previa dice que hay que generarla (no muestra la referencia)', () => {
    render(<PasoPlaca {...props} promocion={copia} inspiracion={insp} escenas={[]} />)
    expect(screen.getByText('Generá la imagen para verla.')).toBeInTheDocument()
    expect(screen.queryByAltText('Foto de referencia')).toBeNull()
  })

  it('con la imagen elegida y revisada se puede armar la versión final (gratis)', async () => {
    const f = vi.fn(async () => json({ url: 'https://x/final.png', hash: 'h', reutilizada: false, promocion: { ...copia, revision: 6, placaLista: true } }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="revisar" promocion={{ ...copia, escenaCreativoId: 'c2' }} inspiracion={insp} escenas={[genCopia([cre('c2', ver(), { esLaElegida: true, elegida: true })])]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ver la versión final' }))
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(String((f.mock.calls[0] as unknown[])[0])).toBe('/api/promociones/p1/placa')
  })

  it('si cambiaste los textos después de generar: avisa, dice cuánto sale otra y NO deja armar la versión final', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="revisar" promocion={{ ...copia, escenaCreativoId: 'c2' }} inspiracion={insp} verificacionUsd={0.05} escenas={[genCopia([cre('c2', ver(), { esLaElegida: true, elegida: true })], { textosVigentes: false })]} />)
    expect(screen.getByText(/Cambiaste los textos: la imagen tiene los anteriores. Generá otra/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ver la versión final' })).toBeDisabled()
  })

  it('una imagen elegida con la revisión pendiente de verificar no deja armar la versión final', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="revisar" promocion={{ ...copia, escenaCreativoId: 'c2' }} inspiracion={insp} escenas={[genCopia([cre('c2', ver({ estado: 'difiere', diferencias: [{ campo: 'modelo', motivo: 'falta', esperado: 'TRK 502', leido: null }] }), { esLaElegida: true, elegida: true })])]} />)
    expect(screen.getByRole('button', { name: 'Ver la versión final' })).toBeDisabled()
  })

  it('el lector no ve ningún control: ni los textos, ni "Revisar de nuevo", ni "Ver precio"', () => {
    const v = ver({ estado: 'error', puedeReverificar: true, costoReverificarUsd: 0.05 })
    render(<PasoPlaca {...props} promocion={copia} inspiracion={insp} puedeEditar={false} escenas={[genCopia([cre('c1', v)])]} />)
    expect(screen.queryByTestId('textos-copia')).toBeNull()
    expect(screen.queryByRole('button', { name: /Revisar de nuevo/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Ver precio' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Usar la inspiración|Cambiar/ })).toBeNull()
  })

  it('cambiar la frase se guarda sola por el camino de siempre (dentro de diseno)', async () => {
    const f = vi.fn(async () => json({ promocion: { ...copia, revision: 6, diseno: { frase: 'Rompé la rutina' } }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="textos" promocion={copia} inspiracion={insp} />)
    const input = screen.getByRole('textbox', { name: 'Frase' })
    fireEvent.change(input, { target: { value: 'Rompé la rutina' } })
    fireEvent.blur(input)
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(cuerpoDe(f)).toMatchObject({ revision: 5, diseno: expect.objectContaining({ frase: 'Rompé la rutina' }) })
  })
})

describe('<PasoPlaca> · sacar textos de la placa (gratis, mismo camino de guardado)', () => {
  const enImpactante = { ...base, plantilla: 'impactante_textura', fondo: 'estudio_oscuro', posicionMoto: 'centro' as const }

  it('en una plantilla de diseño, destildar "Precio" guarda ocultos y no estima ni confirma nada', async () => {
    const f = vi.fn(async () => json({ promocion: { ...enImpactante, revision: 6, diseno: { ocultos: ['precio'] } }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="textos" promocion={enImpactante} />)
    fireEvent.click(within(screen.getByTestId('mostrar-textos')).getByRole('checkbox', { name: 'Precio' }))
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(cuerpoDe(f)).toEqual({ revision: 5, diseno: { ocultos: ['precio'] } })
    expect((f.mock.calls as unknown[][]).map((c) => String(c[0]))).toEqual([expect.stringMatching(/\/api\/promociones\//)])
  })

  it('en una clásica también (sin Consultanos)', async () => {
    const clasica = { ...base, plantilla: 'oferta_abajo', fondo: 'fondo_estudio' }
    const f = vi.fn(async () => json({ promocion: { ...clasica, revision: 6, diseno: { ocultos: ['frase'] } }, avisos: [] }))
    vi.stubGlobal('fetch', f)
    render(<PasoPlaca {...props} parteDeLaUrl="textos" promocion={clasica} />)
    const g = screen.getByTestId('mostrar-textos')
    expect(within(g).queryByRole('checkbox', { name: 'Consultanos' })).toBeNull()
    fireEvent.click(within(g).getByRole('checkbox', { name: 'Frase' }))
    await waitFor(() => expect(f).toHaveBeenCalled())
    expect(cuerpoDe(f)).toEqual({ revision: 5, diseno: { ocultos: ['frase'] } })
  })

  it('refleja lo guardado: lo sacado queda destildado', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="textos" promocion={{ ...enImpactante, diseno: { ocultos: ['lugar', 'logo999', 'logoConcesionaria'] } }} />)
    const g = screen.getByTestId('mostrar-textos')
    expect(within(g).getByRole('checkbox', { name: 'Lugar' })).not.toBeChecked()
    expect(within(g).getByRole('checkbox', { name: 'Logos' })).not.toBeChecked()
    expect(within(g).getByRole('checkbox', { name: 'Modelo' })).toBeChecked()
  })

  it('el lector no ve los controles, ni en diseño ni en clásica', () => {
    render(<PasoPlaca {...props} promocion={enImpactante} puedeEditar={false} />)
    expect(screen.queryByTestId('mostrar-textos')).not.toBeInTheDocument()
    render(<PasoPlaca {...props} promocion={{ ...base, plantilla: 'oferta_abajo', fondo: 'fondo_estudio' }} puedeEditar={false} />)
    expect(screen.queryByTestId('mostrar-textos')).not.toBeInTheDocument()
  })
})

describe('<PasoPlaca> · el paso en partes (ADR-042)', () => {
  it('un link viejo (?paso=4, sin parte) abre en la primera parte con algo faltante: sin diseño, el Diseño', () => {
    render(<PasoPlaca {...props} />)
    expect(screen.getByRole('radiogroup', { name: 'Plantillas de diseño' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Descripción del fondo (opcional)')).toBeNull()
    expect(screen.getByRole('button', { name: /Siguiente/ })).toBeDisabled()
    expect(screen.getByText('Para seguir falta: elegir un diseño.')).toBeInTheDocument()
  })

  it('con todo elegido el link viejo abre en Revisar, con las acciones de armar la versión final', () => {
    render(<PasoPlaca {...props} promocion={{ ...conDiseno, escenaCreativoId: ID_ESCENA }} escenas={[gen([escena({ esLaElegida: true })])]} />)
    expect(screen.getByRole('button', { name: 'Ver la versión final' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Siguiente/ })).toBeNull()
  })

  it('cambiar de parte actualiza la URL sin navegar', async () => {
    window.history.replaceState(null, '', '/promocionar/p1?paso=4')
    render(<PasoPlaca {...props} parteDeLaUrl="diseno" promocion={conDiseno} />)
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/ }))
    await waitFor(() => expect(window.location.search).toBe('?paso=4&parte=textos'))
    expect(router.push).not.toHaveBeenCalled()
  })

  it('si no se pudo guardar lo escrito, no cambia de parte y el error se ve', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'Revisá lo que cambiaste.', errores: ['Los montos van solo en el precio.'] }, 400)))
    render(<PasoPlaca {...props} parteDeLaUrl="textos" esperaGuardadoMs={60_000} promocion={{ ...conDiseno, escenaCreativoId: ID_ESCENA }} escenas={[gen([escena({ esLaElegida: true })])]} />)
    fireEvent.change(screen.getByLabelText('Titular'), { target: { value: 'Desde 12 cuotas' } })
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Los montos van solo en el precio')
    expect(screen.getByLabelText('Titular')).toBeInTheDocument()
  })

  it('en la parte Imagen sin imagen elegida no deja seguir y dice qué falta', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="imagen" promocion={conDiseno} />)
    expect(screen.getByRole('button', { name: /Siguiente/ })).toBeDisabled()
    expect(screen.getByText('Para seguir falta: elegir una imagen.')).toBeInTheDocument()
  })

  it('un lector puede mirar las partes pero no ve controles de edición', () => {
    render(<PasoPlaca {...props} parteDeLaUrl="revisar" puedeEditar={false} promocion={{ ...conDiseno, escenaCreativoId: ID_ESCENA }} escenas={[gen([escena({ esLaElegida: true })])]} />)
    expect(screen.queryByRole('button', { name: 'Ver la versión final' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Textos/ }))
  })
})
