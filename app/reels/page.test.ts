import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const leer = (ruta: string) => readFileSync(join(process.cwd(), ruta), 'utf8')

describe('app/reels/page.tsx', () => {
  const fuente = leer('app/reels/page.tsx')
  it('es dinámica, lee el usuario que verificó el proxy y marca Reels como la sección activa', () => {
    expect(fuente).toMatch(/export const dynamic = 'force-dynamic'/)
    expect(fuente).toMatch(/HEADER_USUARIO/)
    expect(fuente).toContain('activa="/reels"')
    expect(fuente).toContain('<ListaReels')
  })
  it('nunca pasa claves ni el cliente de Supabase a un componente', () => {
    expect(fuente).not.toMatch(/supabase=|secretKey=|apiKey=/)
  })
})

describe('app/reels/[promocionId]/page.tsx', () => {
  const fuente = leer('app/reels/[promocionId]/page.tsx')
  it('valida el id, es dinámica y solo muestra los controles según el rol', () => {
    expect(fuente).toMatch(/export const dynamic = 'force-dynamic'/)
    expect(fuente).toMatch(/UUID\.test\(promocionId\)/)
    expect(fuente).toContain('puedeEditar={ctx.puedeEditar}')
  })
  it('nunca pasa claves ni el cliente de Supabase a un componente', () => {
    expect(fuente).not.toMatch(/supabase=|secretKey=|apiKey=/)
  })
})
