import { createMemo, For } from "solid-js"

export type Cells = { x: number; w: number; t: string; f: number; b: number; m: number }
export type Frame = { cols: number; rows: number; lines: Cells[][] }

// One terminal cell in SVG units. OpenMono advances 0.6em, and a 1.25em row lets box drawing connect.
const CELL_WIDTH = 12
const CELL_HEIGHT = 25
const FONT_SIZE = 20
const BASELINE = 19.3

type Rect = { x: number; y: number; width: number; height: number; fill: string }
type Dot = { x: number; y: number; fill: string }
type Run = { x: number; y: number; length: number; text: string; fill: string; style: number }

// Text attribute bits as the terminal records them.
const BOLD = 1
const DIM = 2
const ITALIC = 4

// Block and box-drawing glyphs are drawn as shapes so they line up at any size without depending on the font:
// [left, top, width, height] as fractions of a cell.
const SHAPES: Record<string, [number, number, number, number]> = {
  "█": [0, 0, 1, 1],
  "▀": [0, 0, 1, 0.5],
  "▄": [0, 0.5, 1, 0.5],
  "┃": [0.375, 0, 0.25, 1],
  "╹": [0.375, 0, 0.25, 0.5],
  "■": [0.125, 0.3, 0.75, 0.4],
  "⬝": [0.375, 0.44, 0.25, 0.12],
}

export function TerminalFrame(props: { frame: Frame; palette: string[]; label: string; class?: string }) {
  const drawing = createMemo(() => draw(props.frame, props.palette))
  return (
    <svg
      viewBox={`0 0 ${props.frame.cols * CELL_WIDTH} ${props.frame.rows * CELL_HEIGHT}`}
      class={`block h-auto w-full font-mono ${props.class ?? ""}`}
      font-size={`${FONT_SIZE}`}
      role="img"
      aria-label={props.label}
    >
      <rect width="100%" height="100%" fill={props.palette[0]} />
      <g shape-rendering="crispEdges">
        <For each={drawing().rects}>
          {(rect) => <rect x={rect.x} y={rect.y} width={rect.width} height={rect.height} fill={rect.fill} />}
        </For>
      </g>
      <For each={drawing().dots}>{(dot) => <circle cx={dot.x} cy={dot.y} r={1.6} fill={dot.fill} />}</For>
      <For each={drawing().runs}>
        {(run) => (
          <text
            x={run.x}
            y={run.y}
            textLength={run.length}
            lengthAdjust="spacingAndGlyphs"
            fill={run.fill}
            fill-opacity={run.style & DIM ? 0.6 : 1}
            font-weight={run.style & BOLD ? 700 : 400}
            font-style={run.style & ITALIC ? "italic" : "normal"}
          >
            {run.text}
          </text>
        )}
      </For>
    </svg>
  )
}

function draw(frame: Frame, palette: string[]) {
  const rects: Rect[] = []
  const dots: Dot[] = []
  const runs: Run[] = []

  // Adjacent cells of one color become a single rectangle, so scaled frames show no seams.
  const add = (rect: Rect) => {
    const last = rects[rects.length - 1]
    if (last && last.y === rect.y && last.height === rect.height && last.fill === rect.fill) {
      if (Math.abs(last.x + last.width - rect.x) < 0.01) {
        last.width += rect.width
        return
      }
    }
    rects.push(rect)
  }

  frame.lines.forEach((line, row) => {
    const top = row * CELL_HEIGHT
    line
      .filter((cells) => cells.b !== 0)
      .forEach((cells) =>
        add({
          x: cells.x * CELL_WIDTH,
          y: top,
          width: cells.w * CELL_WIDTH,
          height: CELL_HEIGHT,
          fill: palette[cells.b],
        }),
      )
  })

  frame.lines.forEach((line, row) => {
    const top = row * CELL_HEIGHT
    line.forEach((cells) => {
      const fill = palette[cells.f]
      const word = { start: 0, text: "" }
      const flush = () => {
        if (!word.text) return
        runs.push({
          x: word.start * CELL_WIDTH,
          y: top + BASELINE,
          length: [...word.text].length * CELL_WIDTH,
          text: word.text,
          fill,
          style: cells.m,
        })
        word.text = ""
      }
      Array.from(cells.t).forEach((char, offset) => {
        const column = cells.x + offset
        const shape = SHAPES[char]
        const code = char.codePointAt(0) ?? 0
        if (char === " ") return flush()
        if (shape) {
          flush()
          const [left, up, width, height] = shape
          return add({
            x: (column + left) * CELL_WIDTH,
            y: top + up * CELL_HEIGHT,
            width: width * CELL_WIDTH,
            height: height * CELL_HEIGHT,
            fill,
          })
        }
        // Braille spinner: each bit of the code point is one dot in a 2 by 4 grid.
        if (code >= 0x2800 && code <= 0x28ff) {
          flush()
          return [0, 1, 2, 3, 4, 5, 6, 7]
            .filter((bit) => (code - 0x2800) & (1 << bit))
            .forEach((bit) =>
              dots.push({
                x: column * CELL_WIDTH + (bit === 6 || bit < 3 ? 3.5 : 8.5),
                y: top + 4.5 + (bit === 6 || bit === 7 ? 3 : bit % 3) * 5,
                fill,
              }),
            )
        }
        if (!word.text) word.start = column
        word.text += char
      })
      flush()
    })
  })

  return { rects, dots, runs }
}
