// An abstract scribble, not a real or name-like signature.
const STROKE = 'M30 62c8-22 16-30 20-20s-6 26 4 22 14-30 22-26-2 24 8 22 12-18 20-16 6 10 26 4'

export function DrawGuide() {
  return (
    <ul id="draw-guide" className="guide__tips hint">
      <li>Firme grande, usando casi todo el ancho del recuadro.</li>
      <li>Con mouse, mantenga presionado el botón izquierdo mientras traza. También puede usar el dedo o un lápiz óptico.</li>
      <li>Puede levantar el trazo las veces que necesite. Para empezar de nuevo, use «Borrar dibujo».</li>
      <li>Si le cuesta dibujar, use la opción «Desde una foto».</li>
    </ul>
  )
}

export function PhotoGuide() {
  return (
    <div className="guide">
      <ul id="photo-guide" className="guide__tips hint">
        <li>Use papel blanco sin rayas ni cuadrícula y tinta negra o azul oscura.</li>
        <li>Firme con un trazo grueso y tome la foto de cerca: los trazos finos o claros se pierden.</li>
        <li>Busque luz pareja. Evite sombras con borde marcado, como la de la mano o el teléfono.</li>
        <li>Encuadre solo la firma sobre el papel. La mesa, los bordes u otros escritos pueden quedar incluidos.</li>
      </ul>
      <div className="guide__examples">
        <figure className="guide__example">
          <svg viewBox="0 0 160 100" role="img" aria-label="Ejemplo correcto: una firma oscura sobre una hoja blanca lisa.">
            <rect className="guide__paper" width="160" height="100" />
            <path className="guide__ink" d={STROKE} />
          </svg>
          <figcaption>
            <strong>Bien:</strong> papel liso, firma oscura y completa.
          </figcaption>
        </figure>
        <figure className="guide__example">
          <svg
            viewBox="0 0 160 100"
            role="img"
            aria-label="Ejemplo incorrecto: hoja rayada, con una sombra de borde marcado y la mesa a un costado."
          >
            <rect className="guide__paper" width="160" height="100" />
            <path className="guide__rule" d="M0 25h160M0 50h160M0 75h160" />
            <path className="guide__ink" d={STROKE} />
            <path className="guide__shadow" d="M92 0h68v100h-68z" />
            <rect className="guide__table" width="18" height="100" />
          </svg>
          <figcaption>
            <strong>Mal:</strong> rayas, sombra marcada y mesa a la vista.
          </figcaption>
        </figure>
      </div>
    </div>
  )
}
