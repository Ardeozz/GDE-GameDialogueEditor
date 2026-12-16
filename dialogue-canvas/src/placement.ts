import type { Project, Point } from './project'
import type { Card } from './graph'
export const width = (kind: Card['kind']) => (kind === 'line' ? 270 : 240)

// Search outward from the midpoint without repositioning either endpoint.
export function vacant(
  p: Pick<Project, 'graph' | 'layout'>,
  preferred: Point,
  measure: (id: string) => number | undefined,
  w = 270,
  h = 90,
) {
  const boxes = p.graph.cards.map((c) => {
    const { x, y } = p.layout.positions[c.id]
    return {
      left: x - 24,
      right: x + width(c.kind) + 24,
      top: y - 14 - c.actions.length * 56,
      bottom: y + (measure(c.id) ?? 110) + 14,
    }
  })
  for (let n = 0; ; n++) {
    for (let i = 0; i <= n; i++) {
      for (const signY of [1, -1])
        for (const signX of [1, -1]) {
          const x = preferred.x + i * 24 * signX,
            y = preferred.y + (n - i) * 18 * signY
          if (!boxes.some((b) => x + w > b.left && x < b.right && y + h > b.top && y < b.bottom))
            return { x, y }
        }
    }
  }
}
