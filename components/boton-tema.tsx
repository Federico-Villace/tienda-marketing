'use client'

import { useEffect, useState } from 'react'

export type Tema = 'sistema' | 'claro' | 'oscuro'

/** Clave de localStorage; el script de app/layout.tsx la lee antes de pintar para que no parpadee. */
export const CLAVE_TEMA = 'tema'

const SIGUIENTE: Record<Tema, Tema> = { sistema: 'claro', claro: 'oscuro', oscuro: 'sistema' }
const NOMBRE: Record<Tema, string> = { sistema: 'automático (como el equipo)', claro: 'claro', oscuro: 'oscuro' }
const ICONO: Record<Tema, string> = { sistema: '◐', claro: '☀', oscuro: '☾' }

function leer(): Tema {
  try {
    const t = localStorage.getItem(CLAVE_TEMA)
    return t === 'claro' || t === 'oscuro' ? t : 'sistema'
  } catch {
    return 'sistema'
  }
}

function aplicar(t: Tema) {
  const raiz = document.documentElement
  if (t === 'sistema') delete raiz.dataset.tema
  else raiz.dataset.tema = t
  try {
    if (t === 'sistema') localStorage.removeItem(CLAVE_TEMA)
    else localStorage.setItem(CLAVE_TEMA, t)
  } catch {
    // Sin almacenamiento (modo privado): el tema vale hasta recargar.
  }
}

/** Alterna automático → claro → oscuro. Es una preferencia del navegador: no toca la base. */
export function BotonTema() {
  // Arranca en 'sistema' para coincidir con el HTML del servidor; el valor guardado se lee al montar.
  const [tema, setTema] = useState<Tema>('sistema')
  useEffect(() => setTema(leer()), [])

  const cambiar = () => {
    const nuevo = SIGUIENTE[tema]
    aplicar(nuevo)
    setTema(nuevo)
  }

  return (
    <button
      type="button"
      onClick={cambiar}
      aria-label={`Tema ${NOMBRE[tema]}. Cambiar a ${NOMBRE[SIGUIENTE[tema]]}`}
      title={`Tema ${NOMBRE[tema]}`}
      className="py-1 text-base text-(--color-tenue) hover:opacity-70"
    >
      {ICONO[tema]}
    </button>
  )
}
