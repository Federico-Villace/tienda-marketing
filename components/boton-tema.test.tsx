import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { BotonTema, CLAVE_TEMA } from './boton-tema'

describe('<BotonTema>', () => {
  beforeEach(() => {
    localStorage.clear()
    delete document.documentElement.dataset.tema
  })

  it('alterna automático → claro → oscuro → automático y lo recuerda en el navegador', () => {
    render(<BotonTema />)
    const boton = screen.getByRole('button', { name: /Tema automático/ })

    fireEvent.click(boton)
    expect(document.documentElement.dataset.tema).toBe('claro')
    expect(localStorage.getItem(CLAVE_TEMA)).toBe('claro')

    fireEvent.click(boton)
    expect(document.documentElement.dataset.tema).toBe('oscuro')
    expect(localStorage.getItem(CLAVE_TEMA)).toBe('oscuro')

    fireEvent.click(boton)
    expect(document.documentElement.dataset.tema).toBeUndefined()
    expect(localStorage.getItem(CLAVE_TEMA)).toBeNull()
  })

  it('al montar muestra el tema guardado', () => {
    localStorage.setItem(CLAVE_TEMA, 'claro')
    render(<BotonTema />)
    expect(screen.getByRole('button', { name: /Tema claro/ })).toBeInTheDocument()
  })
})
