import { useId, useRef } from 'react'
import type { KeyboardEvent, MouseEvent, PointerEvent } from 'react'
import type { PlacementCaption, PlacementPreview } from '../../services/api'
import { boxHeight, clampBox, dragBox, nudgeBox, placeAt, resizeBox } from './placement'
import type { Box, PlacementGeometry } from './placement'

interface Props {
  preview: PlacementPreview
  signatureDataUrl: string
  /** Null until the user places the signature. */
  box: Box | null
  onBoxChange: (box: Box) => void
}

interface Gesture {
  kind: 'move' | 'resize'
  startX: number
  startY: number
  start: Box
  frame: { width: number; height: number }
}

const pct = (v: number) => `${Math.round(v * 100)}%`
/** For layout: whole percentages would visibly distort the caption strip. */
const cssPct = (v: number) => `${Number((v * 100).toFixed(3))}%`

/** The caption as the PDF draws it, in PDF points: `width` x `height` is the strip under the signature. */
function Caption({ caption, width, height, scale }: { caption: PlacementCaption; width: number; height: number; scale: number }) {
  const longest = Math.max(...caption.lines.map((line) => line.width))
  const fontSize = Math.min(caption.fontSize * scale, width / longest)
  const ruleY = caption.ruleGap * scale
  return (
    <svg
      className="placement__text"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMinYMin meet"
      role="img"
      aria-label={caption.lines.map((line) => line.text).join('. ')}
      pointerEvents="none"
    >
      <line x1={0} x2={width} y1={ruleY} y2={ruleY} stroke="currentColor" strokeWidth={0.5 * scale} />
      {caption.lines.map((line, i) => (
        <text
          key={i}
          x={0}
          y={ruleY + (i + 1) * caption.lineHeight * scale}
          fontSize={fontSize}
          textLength={line.width * fontSize}
          lengthAdjust="spacingAndGlyphs"
          fill="currentColor"
        >
          {line.text}
        </text>
      ))}
    </svg>
  )
}

export function PlacementPicker({ preview, signatureDataUrl, box, onBoxChange }: Props) {
  const uid = useId()
  const frameRef = useRef<HTMLDivElement>(null)
  const gesture = useRef<Gesture | null>(null)
  const focusStamp = useRef(false)
  const geometry: PlacementGeometry = {
    aspect: preview.signatureAspect,
    pageWidth: preview.pageWidth,
    pageHeight: preview.pageHeight,
    captionHeight: preview.captionHeight,
  }
  const height = box ? boxHeight(box.width, geometry) : 0
  const imageShare = (height - geometry.captionHeight) / height

  function place(px: number, py: number) {
    focusStamp.current = true
    onBoxChange(placeAt(px, py, box?.width ?? preview.defaultWidth, geometry))
  }

  function onPageClick(e: MouseEvent<HTMLDivElement>) {
    // Clicks on the stamp end a drag or resize; only the bare page places it.
    if (e.target !== e.currentTarget) return
    const rect = e.currentTarget.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return
    place((e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height)
  }

  function focusWhenPlaced(node: HTMLDivElement | null) {
    if (!node || !focusStamp.current) return
    focusStamp.current = false
    node.focus({ preventScroll: true })
  }

  function begin(kind: Gesture['kind'], e: PointerEvent<HTMLElement>) {
    const rect = frameRef.current?.getBoundingClientRect()
    if (!box || !rect || rect.width === 0 || rect.height === 0) return
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    gesture.current = {
      kind,
      startX: e.clientX,
      startY: e.clientY,
      start: box,
      frame: { width: rect.width, height: rect.height },
    }
    if (kind === 'move') e.currentTarget.focus()
  }

  function track(e: PointerEvent<HTMLElement>) {
    const g = gesture.current
    if (!g) return
    const dx = e.clientX - g.startX
    const dy = e.clientY - g.startY
    onBoxChange(
      g.kind === 'move' ? dragBox(g.start, dx, dy, g.frame, geometry) : resizeBox(g.start, dx, g.frame, geometry),
    )
  }

  function end(e: PointerEvent<HTMLElement>) {
    gesture.current = null
    e.currentTarget.releasePointerCapture?.(e.pointerId)
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (!box) return
    if (e.key === '+' || e.key === '=' || e.key === '-') {
      e.preventDefault()
      onBoxChange(clampBox({ ...box, width: box.width + (e.key === '-' ? -0.01 : 0.01) }, geometry))
      return
    }
    const next = nudgeBox(box, e.key, e.shiftKey, geometry)
    if (next !== box) {
      e.preventDefault()
      onBoxChange(next)
    }
  }

  const where = box
    ? `Firma a ${pct(box.x)} desde la izquierda y ${pct(box.y)} desde arriba, con ${pct(box.width)} del ancho de la página.`
    : 'La firma todavía no está ubicada.'
  const hintId = `${uid}-hint`

  return (
    <div className="placement">
      <p className="hint" id={hintId}>
        {box
          ? 'Arrastre la firma o haga clic en la página para moverla. Con la firma seleccionada, use las flechas (mantenga Mayús para pasos más grandes; + y - cambian el tamaño).'
          : `Haga clic o toque en la página ${preview.page} donde debe ir la firma.`}
      </p>

      {!box && (
        <button className="btn btn--outline" type="button" onClick={() => place(0.5, 0.5)}>
          Ubicar firma
        </button>
      )}

      <div className="placement__frame" ref={frameRef} onClick={onPageClick}>
        <img className="placement__page" src={preview.previewDataUrl} alt="Última página de la factura" draggable={false} />
        {box && (
          <div
            className="placement__stamp"
            ref={focusWhenPlaced}
            role="group"
            aria-label="Posición de la firma en la última página"
            aria-describedby={hintId}
            tabIndex={0}
            style={{ left: cssPct(box.x), top: cssPct(box.y), width: cssPct(box.width), height: cssPct(height) }}
            onKeyDown={onKeyDown}
            onPointerDown={(e) => begin('move', e)}
            onPointerMove={track}
            onPointerUp={end}
            onPointerCancel={end}
          >
            <img
              className="placement__sig"
              src={signatureDataUrl}
              alt=""
              draggable={false}
              style={{ height: `${imageShare * 100}%` }}
            />
            {preview.caption ? (
              <Caption
                caption={preview.caption}
                width={box.width * preview.pageWidth}
                height={preview.captionHeight * preview.pageHeight}
                scale={preview.pageWidth / preview.caption.refPageWidth}
              />
            ) : (
              <span className="placement__caption" aria-hidden="true" />
            )}
            <span
              className="placement__handle"
              aria-hidden="true"
              onPointerDown={(e) => begin('resize', e)}
              onPointerMove={track}
              onPointerUp={end}
              onPointerCancel={end}
            />
          </div>
        )}
      </div>

      {box && (
        <div className="field placement__size">
          <label htmlFor={`${uid}-size`}>Tamaño de la firma</label>
          <input
            id={`${uid}-size`}
            type="range"
            min={0.08}
            max={0.6}
            step={0.01}
            value={box.width}
            onChange={(e) => onBoxChange(clampBox({ ...box, width: Number(e.target.value) }, geometry))}
          />
        </div>
      )}

      <p className="hint" role="status">
        {where}
      </p>
    </div>
  )
}
