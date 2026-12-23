/** Canvas operations as SVG, to see the drawing outside the app. It covers the operations shapes.ts writes. */
export function toSvg(ops: readonly CanvasOp[], width: number, height: number): string {
  const list = (points: readonly number[][] = []) =>
    points.map(([x, y]) => `${x!.toFixed(2)},${y!.toFixed(2)}`).join(" ")
  const shapes = ops.map((op) => {
    switch (op.kind) {
      case "polygon":
        return `<polygon points="${list(op.points)}" fill="${op.fill}"/>`
      case "polyline":
        return `<${op.closed ? "polygon" : "polyline"} points="${list(op.points)}" fill="none" stroke="${op.color}" stroke-width="${op.width}" stroke-linecap="${op.cap}" stroke-linejoin="${op.join}"/>`
      case "circle":
        return `<circle cx="${op.center![0]}" cy="${op.center![1]}" r="${op.radius}" fill="${op.fill ?? "none"}" stroke="${op.stroke ?? "none"}" stroke-width="${op.strokeWidth}"/>`
      case "path":
        return `<path d="${op.d}" fill="${op.fill}" fill-rule="${op.fillRule}"/>`
      default:
        throw new Error(`the preview does not draw "${op.kind}"`)
    }
  })

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${shapes.join("")}</svg>`
}
