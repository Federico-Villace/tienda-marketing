# 05 · Costos de IA

> **Imagen:** precios oficiales de Google (https://ai.google.dev/gemini-api/docs/pricing,
> actualizada el 19-oct-2026, consultada el 21-oct-2026). Viven en
> `lib/productor/precios.ts`, que es la única fuente: el servidor, el catálogo y
> el simulador leen de ahí.
> **Video:** sigue saliendo de comparativas públicas del 22-sep-2026 y es
> **referencial**: no se puede generar todavía. Antes de comprometer un número de
> video con el cliente, confirmarlo contra la página oficial y sumar un 20% de colchón.

## La regla del proyecto

> Todo lo que es texto cuesta centavos. Todo lo que es imagen o video cuesta
> dólares. Por eso lo que cuesta dólares vive detrás de un click humano.

## Imagen — precios oficiales (1K)

El Productor (ADR-022) usa la Gemini API. Solo se genera a **1K** (1024 px de lado
mayor), una imagen por request.

| Motor | Id | USD / imagen (1K) | Uso |
|---|---|---|---|
| Nano Banana 2.1 | `gemini-nano-banana-2.1` | **0,0336** | **Por defecto.** Barato y rápido |
| Gemini 3 Pro Image | `gemini-3-pro-image` | 0,134 | Pieza final, solo si se justifica |

Cómo cobra Google (US$ por millón de tokens): una imagen 1K son 1120 tokens de
salida de imagen, y además se cobra la **entrada** y el **texto y pensamiento** de
salida.

| Motor | Entrada | Salida de texto y pensamiento | Salida de imagen |
|---|---|---|---|
| Nano Banana 2.1 | 1,50 | 7,50 | 30,00 (1120 tokens = 0,0336) |
| Gemini 3 Pro Image | 2,00 | 12,00 | 120,00 (1120 tokens ≈ 0,134) |

**Qué se muestra y qué se cobra.** La pantalla muestra el precio de lista por
imagen y un **tope** que suma, por imagen, 1500 tokens de entrada y un presupuesto
de pensamiento (1000 tokens en Nano Banana 2.1, 4000 en Pro). Ese tope es lo que se
guarda como `costo_estimado_usd` y lo que cuenta contra el tope mensual: es
conservador a propósito. En Nano Banana 2.1 se pide `thinking_level: minimal` para
bajarlo. El **costo real** sale de los tokens que informa `usage` en la respuesta;
si Google no manda `usage`, se registra la tarifa fija por imagen. Siempre queda un
número, nunca `null`.

| Motor | Lista por imagen | Tope por imagen |
|---|---|---|
| Nano Banana 2.1 | US$ 0,0336 | US$ 0,04335 |
| Gemini 3 Pro Image | US$ 0,134 | US$ 0,185 |

**Editar una foto (ADR-023).** Mandar la foto como imagen de entrada suma tokens de
entrada, que se presupuestan en el tope (`tokensImagenEntrada` en
`lib/productor/precios.ts`):

| Motor | Tokens de la foto | Origen | Tope por imagen con foto |
|---|---|---|---|
| Nano Banana 2.1 | 1120 | **Supuesto conservador** (el máximo de `media_resolution` por defecto; Google no lo publica) | US$ 0,04503 |
| Gemini 3 Pro Image | 560 | Oficial: "560 tokens or $0.0011 per image" ([pricing](https://ai.google.dev/gemini-api/docs/pricing), verificado el 22-oct-2026) | US$ 0,18612 |

La cuenta de Nano Banana 2.1: 0,0336 + (1500 + 1120) × 1,5 / 1e6 + 1000 × 7,5 / 1e6 =
0,04503. Ejemplo: **2 variantes con Nano Banana 2.1 = tope US$ 0,09006** (en la
pantalla: "Confirmar US$ 0,09006"; el precio de lista es US$ 0,0672). El costo real
sigue saliendo de `usage.total_input_tokens`, que ya incluye la imagen: en la
prueba (`docs/08` sección 15) se compara con los 1120 presupuestados.

**Modelos que no se usan** (según la misma página): `imagen-4.0-generate` está
apagado; `gemini-3.1-flash-lite-image` (US$ 0,0336, solo 1K) y
`gemini-3.1-flash-image` (US$ 0,067) existen pero no están cargados; 
`gemini-2.5-flash-image` es legacy. Un modelo que no figura en
`lib/productor/precios.ts` **no se puede usar**: el servidor devuelve error antes
de cualquier llamada.

**Otras condiciones del servicio:** todas las imágenes llevan SynthID; la API
Batch cuesta 50% menos pero tarda hasta 24 h (no se usa); con `store` en true
Google guarda la interacción 55 días, por eso el Productor manda `store: false`.

## Video — Reels con Gemini Omni (ADR-043)

**Modelo:** `gemini-omni-1.2-flash` (pago; no tiene capa gratis). Precio oficial verificado el 2026-11-30 en [aistudio.google.com/docs/pricing](https://aistudio.google.com/docs/pricing):
entrada US$ 1,50 por millón de tokens (texto e imagen), salida de texto y pensamiento US$ 9 por millón, **salida de video US$ 12 por millón**. En 720p el video cuenta **5.792 tokens por segundo**,
o sea ~US$ 0,07 por segundo. `gemini-omni-1.1-flash` se rutea a 1.2 desde el 3-dic-2026 (se usa 1.2 directo).

| Reel (720p, 9:16, sin audio) | Estimado que se muestra | Qué suma |
|---|---|---|
| **8 s** (por defecto) | **~US$ 0,70** (0,693554) | 46.336 tokens de video (US$ 0,556) + entrada de texto y foto (2.620 tokens, US$ 0,004) + pensamiento (2.000 tokens, US$ 0,018), **+20% de margen** |
| **15 s** | **~US$ 1,28** (1,277388) | 86.880 tokens de video (US$ 1,043) + lo mismo |

- El estimado **depende de la duración** y se recalcula en el servidor al confirmar. El real sale del `usage` de Gemini (tokens de video x 12 + entrada x 1,5 + texto y pensamiento x 9) y queda siempre como número.
- Armar el reel (pegar la placa con ffmpeg), rearmarlo y la placa de cierre son **gratis**: no llaman a ningún modelo.
- Un timeout de Gemini registra el estimado; un reel cortado a mitad también (R53). Un bloqueo de seguridad cobra lo que informe el `usage` (a confirmar).
- **A confirmar con un clip real:** cuántos tokens cuenta la foto de entrada (se supuso 1.120, conservador), la forma exacta del `usage` de video y la latencia (R54).
- Costo de un mes típico: 4 reels de 8 s = ~US$ 2,80; con el tope mensual (`PRESUPUESTO_MENSUAL_USD`) como siempre.

## Video — otros motores (referencial, no disponible)

| Motor | USD / segundo | Nota |
|---|---|---|
| Runway Gen-4 Turbo | 0,05 | Referencia de arranque |
| Kling 3.0 | 0,09 – 0,14 | Buen equilibrio |
| Sora 2 (base) | 0,10 | Buen equilibrio |
| Gemini Omni 1.1 Flash | ~0,10 (720p) | Reemplaza a Veo 3.1 |
| Runway Gen-4.5 | 0,12 | Calidad alta |
| Sora 2 Pro | 0,30 – 0,50 | Pieza premium |

**Veo 3.1** (las tres variantes, en preview) **se apaga el 22-oct-2026** y salió del
catálogo. El video es un cambio aparte; la pantalla lo marca "referencial, no
disponible".

## Por qué el estimador es una funcionalidad y no un adorno

Un mes de contenido para 999 Motos: **20 imágenes + 4 videos de 8 segundos**
(precios de lista; el video es referencial).

| Configuración | Cuenta | Total del mes | Al año |
|---|---|---|---|
| **Económica** — Nano Banana 2.1 + Runway Gen-4 Turbo | 20 × 0,0336 + 32 × 0,05 | **USD 2,27** | USD 27 |
| **Premium** — Gemini 3 Pro Image + Sora 2 Pro | 20 × 0,134 + 32 × 0,30 | **USD 12,28** | USD 147 |

**Más de cinco veces de diferencia por el mismo mes de contenido.** Solo las
imágenes: 20 con Nano Banana 2.1 son USD 0,67; con Pro, USD 2,68 (cuatro veces).

Esa es toda la razón de existir de la compuerta de costo y del selector de motor.
No es una pantalla linda: es la diferencia entre que Julián gaste unos pocos
dólares al año o varias veces más sin entender por qué. Los dos casos están
vigilados por `lib/creativos/motores.test.ts`.

## El tope mensual

`PRESUPUESTO_MENSUAL_USD` es el tope de gasto en imágenes por mes calendario (hora
de Buenos Aires). **Sin esa variable el Productor está apagado.** El gasto del mes
es el costo real de lo ya generado más el estimado de lo que está en vuelo; si
gastado + estimado supera el tope, el servidor responde 402 sin llamar a Google.
Para 999 Motos un tope de **USD 10** cubre ~230 imágenes con Nano Banana 2.1 al
tope por imagen.

## Análisis estructurado del tablero (Analista v4, ADR-033)

Un click de director u operador en /tablero. `gpt-6-luna`: ~6.000 tokens de entrada (agregados y
hechos) y ~4.500 de salida (el JSON de ~2.500 más el razonamiento) ≈ **US$ 0,003**, que es lo que dice
el botón (`lib/analista/costos.ts`). El mismo período con los mismos datos no se paga dos veces (caché por
hash). Los destacados ("Lo que funcionó y lo que no") y los formatos en barras no usan IA: cuestan 0.
El costo real queda en `analisis.costo_usd`. Si el modelo devuelve una respuesta inválida (502), el
costo se pierde y solo se loguea.

## Costo de una promoción típica (ADR-027)

| Paso | Qué hace | Costo aproximado |
|---|---|---|
| 2 | Análisis de 90 días de la marca (texto) | ~US$ 0,002 (el del tablero, estructurado v4, ~US$ 0,003) |
| 3 | 3 textos (texto) | ~US$ 0,003 (otras 3: otro ~US$ 0,003) |
| 4 | Escena de Gemini, 2 variantes con la foto de entrada | ~US$ 0,09 al tope; el costo real es menor |
| 4 | Componer la placa (satori) | gratis |
| 5 y 6 | Aprobar, descargar, copiar | gratis |
| | **Total** | **~US$ 0,09 por promoción** |

Los pasos 2 y 3 muestran su precio aproximado en el botón (se calcula con los
precios de `lib/agentes/precios.ts` y un tamaño típico de llamada; el costo real se
registra al terminar). El paso 4 usa la compuerta de siempre: "Ver precio" y
"Confirmar US$ X", con el tope mensual. Con el tope de USD 10 entran ~100
promociones por mes.

### Costo de una tanda (ADR-028)

Una promoción para N marcas no cuesta N veces: la escena de Gemini es una sola (el
prompt no usa la marca) y la marca va en el texto de la placa, que es gratis. Con las 7
marcas: análisis 7 × ~US$ 0,002 + textos 7 × ~US$ 0,003 + 1 escena ~US$ 0,04 ≈ **US$ 0,08**,
contra 7 × ~US$ 0,09 = **US$ 0,63** si cada marca generara la suya. Los botones de lote
muestran el total antes del click (`~US$ 0,014 (7 × ~US$ 0,002)`) y la imagen sigue por
Ver precio → Confirmar US$ X, con el aviso de cuánto saldría una imagen por marca. El
análisis del Analista con varias marcas es un solo pedido (compara y suma), de costo
similar al de una marca.

### Costo de un lote (ADR-032)

Una imagen por MOTO (las marcas de esa moto la comparten). Tope de Nano Banana 2.1 con foto: US$ 0,045
por imagen (US$ 0,047 con inspiración); el texto, ~US$ 0,003 por placa.

| Lote | Imágenes | Tope imágenes | Texto | Total aprox. |
|---|---|---|---|---|
| 5 motos × 1 marca, 1 variante | 5 | 0,23 | 5 × 0,003 | **~US$ 0,24** |
| 10 motos, 1 variante / 2 variantes | 10 / 20 | 0,45 / 0,90 | 0,03 | ~0,48 / ~0,93 |
| 4 motos × 3 marcas, 1 variante | 4 | 0,18 | 12 × 0,003 | ~0,22 (con 12 escenas serían 0,54) |
| 3 textos sobre una moto, 2 variantes | 2 | 0,09 | 3 × 0,003 | ~0,10 (3 promociones sueltas: 0,28) |

Con el tope de US$ 10 entran unos 40 lotes de 5 motos por mes. La pantalla muestra el total antes de
confirmar ("Confirmar US$ 0,2251 · 5 imágenes (5 motos × 1)") y el servidor lo recalcula.

### Cambios con IA (ADR-034)

Pedirle un cambio a algo que ya existe cuesta mucho menos que hacerlo de cero.

| Qué | Cuánto (tope) | Cómo se controla |
|---|---|---|
| Cambio de una imagen, Nano Banana 2.1, con la foto real (base + foto de entrada) | **~US$ 0,047** por imagen | Compuerta de siempre: Ver precio del cambio → Confirmar US$ X, contra el tope mensual |
| Cambio de una imagen de una pieza (sin foto real, solo la base) | ~US$ 0,045 | Ídem |
| Cambio de una imagen con Gemini 3 Pro Image | ~US$ 0,19 | Ídem |
| Cambio de texto (promoción o pieza), `gpt-6-luna` | **~US$ 0,001** (≈2.500 tokens de entrada y 1.500 de salida) | El botón dice el costo; `abrir_turno` corta a los 30 cambios o US$ 0,05 por ítem y a los US$ 0,50 por día de la organización, ANTES de llamar a OpenAI |

Un cambio de imagen lleva 1 imagen de salida y 2 de entrada (la generada y la foto real); la foto de inspiración
no se reenvía. Un texto inválido se cobra igual (la llamada ya pasó) y queda registrado con su costo real en
`turnos_conversacion`. Los US$ 0,50 diarios los comparte el futuro chat del Analista.

### Costo de la foto de inspiración (ADR-030)

La foto de inspiración es una **segunda imagen de entrada** en el pedido de la escena. No
cambia el precio de lista por imagen: sube solo el **tope** que presupuesta la compuerta, por
los tokens de entrada de esa imagen (Nano Banana 2.1: 1.120 tokens × US$ 1,50 por millón ≈
+US$ 0,0017 por imagen; Gemini 3 Pro Image: 560 × US$ 2 por millón ≈ +US$ 0,0011). Con 2
variantes, la escena de una promoción pasa de ~US$ 0,090 a ~US$ 0,093 al tope; el costo real se
registra de `usage` al terminar y es menor. El botón muestra el total ya incluido
("Confirmar US$ X · Incluye la foto de inspiración"). En una tanda es UNA imagen para las N
marcas, así que la inspiración se paga una vez. Los 1.120 tokens de NB2.1 siguen siendo un
supuesto (R13): se compara con el `usage` real en `docs/08` sección 22.

### Costo de leer la foto de referencia (ADR-039)

Con una foto de inspiración en "Diseño completo", un modelo de **visión** lee el layout de la foto (dónde va cada bloque,
colores y letras) para armar la plantilla "Como tu referencia". Es **texto de salida** (un JSON de ~700 tokens) con la foto como
entrada, pero cuesta más que un texto de OpenAI porque el modelo es de los mejores: por eso tiene su propia compuerta (se ve el
precio y recién "Confirmar US$ X" gasta). Se lee **una vez por foto**: la lectura se guarda y releerla es gratis.

| Modelo (`MODELO_LECTURA_REFERENCIA`) | Id | Entrada (US$ / 1M tokens) | Salida y pensamiento (US$ / 1M) |
|---|---|---|---|
| Gemini 4 Carbon | `gemini-4-carbon` (pasó los 60 s en producción: no es el de por defecto) | 4 | 20 |
| Gemini 4 Argon | `gemini-4-argon` (**por defecto** desde el 16-nov-2026) | **4** (conservador) | **20** (conservador) |
| Gemini 4 Hydrogen | `gemini-4-hydrogen` | 4 | 20 |

> **A confirmar por Federico.** El precio de lanzamiento de Argon es 2 / 10 hasta el 2026-11-30 y pasa a 4 / 20 el 2026-12-01. Se
> carga el conservador (4 / 20) para las tres filas, así el tope mostrado nunca queda corto. Corregirlo es cambiar una fila de
> `PRECIOS_VISION` en `lib/promocion/referencia/precios.ts` (`aConfirmar: true`); nada más del código nombra un precio.

**Qué se muestra y qué se cobra.** El estimado es un **tope** que se redondea hacia arriba al centavo:
(1.500 tokens de prompt + 1.120 de la foto) × US$ 4 / 1e6 + **3.000 tokens de salida** (JSON más pensamiento: se le pide a Gemini
como `max_output_tokens` y se presupuesta entero) × US$ 20 / 1e6 = 0,01048 + 0,06 = US$ 0,07048 → **US$ 0,08** en pantalla
("Leer el diseño · US$ 0,08" y "Confirmar US$ 0,08"). Eso es lo que se guarda como `costo_estimado_usd` y lo que
cuenta contra el tope mensual mientras la lectura está en vuelo. El **costo real** sale de `usage`: entrada + (salida +
pensamiento), cada uno a su precio. Una lectura típica (~2.600 tokens de entrada y ~1.000 de salida con pensamiento) cuesta
**~US$ 0,03**. Sin `usage` (o con basura) y en un timeout se registra el tope; un error de Google o de red, 0. Una respuesta que no
sirve **se cobra igual** (la llamada ya pasó) y la pantalla lo dice.

| Qué | Cuánto | Cómo se controla |
|---|---|---|
| Leer una foto de referencia, Gemini 4 Argon (foto achicada a 1024 px) | **tope US$ 0,08**, real ~US$ 0,03 | Compuerta propia: precio → "Confirmar US$ 0,08" → reserva atómica con tope mensual (`reservar_lectura_referencia`) |
| Releer la misma foto (mismo modelo y prompt) | **gratis** | Caché por sha256 de los bytes: la reserva devuelve la lectura guardada, sin llamar a Gemini |
| Ver cómo queda la placa con la lectura | gratis | Es la vista previa del navegador y satori, sin IA |

Una promoción que usa su referencia suma, **una sola vez**, ~US$ 0,03 (tope 0,08) a la escena de siempre (~US$ 0,09 al tope).

### Costo de la copia fiel (ADR-040)

Cada variante = imagen + revisión de textos (visión, Argon, tope **US$ 0,05**, real ~0,01–0,02). Todo entra en `costo_estimado_usd`
de la generación y por la misma compuerta; las **re-verificaciones** (US$ 0,05) tienen la suya y suman al gasto del mes.

| Qué | Tope mostrado |
|---|---|
| 1 variante, Gemini 3 Pro Image (por defecto) | **~US$ 0,24** (imagen 0,18724 + revisión 0,05) |
| 2 variantes, Pro | ~US$ 0,48 |
| 1 variante, Nano Banana | ~US$ 0,10 |
| Revisar de nuevo una imagen | US$ 0,05 |
| Otro formato (imagen nueva) | como una variante |
| Ver la versión final (pega el logo) | gratis |

**En una tanda** (adenda de ADR-040): una imagen por moto y por juego de textos, todo en un lote con UN total. Con 1 variante Pro: una tanda de 3 marcas que
piden los mismos textos ~US$ 0,24; si dos marcas sin logo dibujable piden otro texto cada una, 3 imágenes ~US$ 0,71. Un lote de 3 textos con 2 variantes Pro:
~US$ 1,42. El máximo es de 10 imágenes por lote.

### Costo de varias motos en una placa (ADR-041)

**Con una foto de referencia** (copia fiel de varias motos) la IA recibe **una foto por moto más la referencia**: cada foto de entrada de más suma sus tokens a la
entrada (Gemini 3 Pro Image: 560 tokens a US$ 2 por millón, unos US$ 0,0011; Nano Banana: 1.120 a US$ 1,5 por millón, unos US$ 0,0017). La revisión de textos sigue
siendo UNA lectura por variante (US$ 0,05 de tope). Todo entra en `costo_estimado_usd` de la generación y por la misma compuerta (Ver precio, Confirmar), con el
precio recalculado en el servidor.

| Qué (Gemini 3 Pro Image, tope) | 1 variante | 2 variantes |
|---|---|---|
| 1 moto (de referencia, para comparar) | ~US$ 0,24 (0,23724) | ~US$ 0,48 |
| 2 motos (3 imágenes de entrada) | ~US$ 0,24 (0,23836) | ~US$ 0,48 |
| 3 motos (4 imágenes) | ~US$ 0,24 (0,23948) | ~US$ 0,48 |
| 4 motos (5 imágenes) | **~US$ 0,25** (0,2406) | ~US$ 0,49 |
| Revisar de nuevo una imagen | US$ 0,05 | |
| Otro formato (imagen nueva) | como una variante | |

Con Nano Banana (más barato, escribe peor los textos): 2 motos ~US$ 0,10 y 4 motos ~US$ 0,11 por variante.

**Sin referencia** (grilla de motos): **gratis**. Se arma con las fotos reales y satori: no llama a ningún modelo, no hay revisión y los otros formatos
(1:1, 4:5, 9:16) también son gratis. El redactor de textos (paso 3) cuesta lo mismo que en una moto sola.

## Estrategia de escalado: barato primero, caro con evidencia

Decisión de Federico, y es la correcta: se arranca con lo económico y se sube por
prueba y error. Para que "prueba y error" no sea tirar plata a ciegas, cada
generación escribe en la tabla `generaciones`:

- qué motor se usó
- el costo estimado **antes** de ejecutar
- el costo real **después**
- quién lo confirmó y cuándo

A los dos meses eso responde la única pregunta que importa: *¿la imagen de USD 0,134
de Pro rindió cuatro veces más que la de USD 0,0336 de Nano Banana?* Si la respuesta es
no, se sigue con el barato. Con datos, no con opinión.

## Costo del MVP: prácticamente cero

El MVP no genera imágenes. Los agentes de texto trabajan sobre agregados:

| Concepto | Estimación |
|---|---|
| Análisis por ejecución (OpenAI `gpt-6-luna`, agregados, no filas crudas) | ~USD 0,001 – 0,0015 |
| Plan de campaña del Estratega (`gpt-6-luna`, texto del análisis + brief) | ~USD 0,002 |
| Una semana del Contenidista (`gpt-6-luna`, texto del plan + notas; tope ~USD 0,004 con 8000 tokens de salida) | ~USD 0,002 |
| Editar, aprobar o descartar un plan o una pieza | USD 0 |
| Ejecuciones reales por mes (con caché activo) | 20 – 40 |
| **Total mensual de IA del MVP** | **menos de USD 1** |

Tres cosas mantienen ese número tan bajo, y las tres son decisiones de diseño:

1. **Agregados en SQL, no filas crudas al modelo.** Postgres suma gratis. Un mes
   de publicaciones pasa de ~40.000 tokens a ~1.500.
2. **Caché por hash.** Un período que ya pasó no cambia: se paga una sola vez por
   más que se abra el tablero cincuenta veces.
3. **Modelo económico por defecto.** `gpt-6-luna` (US$ 0,10 por millón de tokens
   de entrada y US$ 0,50 de salida, según developers.openai.com/api/docs/pricing
   el 20-oct-2026) alcanza de sobra para interpretar agregados. Se sube de modelo cuando haya evidencia de que hace falta, no por
   las dudas.

## Costos de infraestructura

| Servicio | Plan | USD / mes |
|---|---|---|
| Vercel | Hobby / Pro | 0 – 20 |
| Supabase | Free / Pro | 0 – 25 |
| MCP de Meta Ads | Beta abierta | 0 |
| IA (MVP, texto) | — | < 1 |
| IA (Productor, imágenes) | Tope mensual | hasta `PRESUPUESTO_MENSUAL_USD` |

⚠️ El MCP de Meta Ads es gratis **durante la beta** y Meta no anunció precio
futuro. Está registrado como riesgo en [`06-decisiones.md`](06-decisiones.md).

## Fuentes

- [Gemini API · Pricing](https://ai.google.dev/gemini-api/docs/pricing) — imagen (oficial, verificado el 2026-10-19)
- [Gemini API · Pricing](https://ai.google.dev/gemini-api/docs/pricing) — modelo de visión Gemini 4 Argon (por defecto) / Carbon / Hydrogen (**a confirmar**: se cargó el precio conservador de 4 / 20 por millón; ver ADR-039)
- [OpenAI · Pricing](https://developers.openai.com/api/docs/pricing) — texto (oficial, verificado el 2026-10-20)
- [Gemini API · Pricing (AI Studio)](https://aistudio.google.com/docs/pricing) — video Gemini Omni 1.2 Flash (oficial, verificado el 2026-11-30)
- [AI Video API Pricing 2026](https://apiframe.ai/blog/ai-video-api-pricing-2026) — video (comparativa)
- [Veo 3.1 vs Kling 3.0 vs Sora 2 — costos de API 2026](https://modelslab.com/blog/api/veo-3-1-vs-kling-3-sora-2-ai-video-api-cost-2026) — video (comparativa)
