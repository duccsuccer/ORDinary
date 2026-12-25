// Fixed QR version 6-L, byte mode, mask 0.
// shortcut: links over 134 ASCII bytes get copy fallback; upgrade to a versions 1-40 encoder if private links can grow.
const SIZE = 41
const QUIET = 4
const DATA_CODEWORDS = 136
const BLOCK_DATA = 68
const BLOCK_ECC = 18
const MAX_BYTES = 134
// BCH(15,5) format bits for ECC level L (01) and mask 0 (000).
const FORMAT_BITS = 0x77c4

function gfMul(a: number, b: number): number {
  let product = 0
  for (let i = 0; i < 8; i++) {
    if (b & 1) product ^= a
    const carry = a & 0x80
    a = (a << 1) & 0xff
    if (carry) a ^= 0x1d
    b >>= 1
  }
  return product
}

function ecc(data: number[], degree: number): number[] {
  let gen = [1]
  let root = 1
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(gen.length + 1).fill(0)
    for (let j = 0; j < gen.length; j++) {
      next[j] ^= gen[j]
      next[j + 1] ^= gfMul(gen[j], root)
    }
    gen = next
    root = gfMul(root, 2)
  }
  const rem = new Array<number>(degree).fill(0)
  for (const byte of data) {
    const factor = byte ^ rem[0]
    rem.shift()
    rem.push(0)
    if (factor === 0) continue
    for (let j = 0; j < degree; j++) rem[j] ^= gfMul(gen[j + 1], factor)
  }
  return rem
}

export function encodeQr(link: string): boolean[][] | null {
  if (typeof link !== 'string') return null
  const bytes = new TextEncoder().encode(link)
  if (bytes.length > MAX_BYTES) return null

  const bits: number[] = []
  const push = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >> i) & 1)
  }
  push(0b0100, 4)
  push(bytes.length, 8)
  for (const byte of bytes) push(byte, 8)

  const capacityBits = DATA_CODEWORDS * 8
  push(0, Math.min(4, capacityBits - bits.length))
  while (bits.length % 8 !== 0) bits.push(0)
  const data: number[] = []
  for (let i = 0; i < bits.length; i += 8) {
    let value = 0
    for (let j = 0; j < 8; j++) value = (value << 1) | bits[i + j]
    data.push(value)
  }
  for (let pad = 0; data.length < DATA_CODEWORDS; pad++) data.push(pad % 2 === 0 ? 0xec : 0x11)

  const block1 = data.slice(0, BLOCK_DATA)
  const block2 = data.slice(BLOCK_DATA)
  const ecc1 = ecc(block1, BLOCK_ECC)
  const ecc2 = ecc(block2, BLOCK_ECC)
  const codewords: number[] = []
  for (let i = 0; i < BLOCK_DATA; i++) codewords.push(block1[i], block2[i])
  for (let i = 0; i < BLOCK_ECC; i++) codewords.push(ecc1[i], ecc2[i])

  const modules = Array.from({ length: SIZE }, () => new Array<boolean>(SIZE).fill(false))
  const reserved = Array.from({ length: SIZE }, () => new Array<boolean>(SIZE).fill(false))
  const set = (row: number, col: number, dark: boolean) => {
    modules[row][col] = dark
    reserved[row][col] = true
  }

  for (const [top, left] of [[0, 0], [0, SIZE - 7], [SIZE - 7, 0]]) {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const row = top + dr
        const col = left + dc
        if (row < 0 || row >= SIZE || col < 0 || col >= SIZE) continue
        const dark = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6 &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4))
        set(row, col, dark)
      }
    }
  }
  for (let i = 8; i < SIZE - 8; i++) {
    set(6, i, i % 2 === 0)
    set(i, 6, i % 2 === 0)
  }
  // Version 6 has one alignment pattern, centred at (SIZE - 7, SIZE - 7).
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      set(SIZE - 7 + dr, SIZE - 7 + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1)
    }
  }

  const formatCells: [number, number][] = []
  for (let i = 0; i <= 5; i++) formatCells.push([i, 8])
  formatCells.push([7, 8], [8, 8], [8, 7])
  for (let i = 9; i < 15; i++) formatCells.push([8, 14 - i])
  for (let i = 0; i < 8; i++) formatCells.push([8, SIZE - 1 - i])
  for (let i = 8; i < 15; i++) formatCells.push([SIZE - 15 + i, 8])
  for (const [row, col] of formatCells) reserved[row][col] = true
  set(SIZE - 8, 8, true)

  let bit = 0
  for (let right = SIZE - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    const upward = ((right + 1) & 2) === 0
    for (let v = 0; v < SIZE; v++) {
      for (let j = 0; j < 2; j++) {
        const row = upward ? SIZE - 1 - v : v
        const col = right - j
        if (reserved[row][col]) continue
        let dark = false
        if (bit < codewords.length * 8) {
          dark = ((codewords[bit >> 3] >> (7 - (bit & 7))) & 1) === 1
        }
        modules[row][col] = dark
        bit++
      }
    }
  }

  for (let row = 0; row < SIZE; row++) {
    for (let col = 0; col < SIZE; col++) {
      if (!reserved[row][col] && (row + col) % 2 === 0) modules[row][col] = !modules[row][col]
    }
  }
  formatCells.forEach(([row, col], i) => {
    modules[row][col] = ((FORMAT_BITS >> (i % 15)) & 1) === 1
  })
  return modules
}

export default function SyncQr({ link }: { link: string }) {
  const grid = encodeQr(link)
  if (!grid) return <p>Link too long for QR. Copy the private link instead.</p>

  const total = SIZE + QUIET * 2
  let path = ''
  grid.forEach((row, r) => {
    for (let c = 0; c < SIZE; c++) {
      if (!row[c]) continue
      let end = c + 1
      while (end < SIZE && row[end]) end++
      path += `M${c + QUIET} ${r + QUIET}h${end - c}v1h${c - end}z`
      c = end - 1
    }
  })

  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={245} height={245} viewBox={`0 0 ${total} ${total}`}
      style={{ maxWidth: '100%', height: 'auto' }}
      role="img" aria-label="Private sync QR code" shapeRendering="crispEdges">
      <rect width={total} height={total} fill="#ffffff" />
      <path d={path} fill="#000000" />
    </svg>
  )
}
