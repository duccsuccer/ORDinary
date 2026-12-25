import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import SyncQr, { encodeQr } from './SyncQr'

const VECTOR_LINK = 'https://ordinary.example/plan#share=' +
  'aB3dEf7hIj1kLm9nOp5qRs3tUv7wXy1zYu2mNp4q'.repeat(2)

// Independent QR version 6-L, mask 0 matrix for VECTOR_LINK (116 bytes).
// Derived from QuickChart's encoder output (same payload, mask 7), unmasked and re-masked to mask 0.
const VECTOR_ROWS = [
  '11111110010000011010010110110101001111111',
  '10000010001001011101110101011001101000001',
  '10111010110010011001100110001010001011101',
  '10111010010101010100100111111001001011101',
  '10111010010000000111000101010101001011101',
  '10000010011000000111000100111101101000001',
  '11111110101010101010101010101010101111111',
  '00000000111011101101111101011101000000000',
  '11101111111101010100110111101101111000100',
  '01100001101000101000110111001100111000001',
  '11100111001001001100001001101010101000101',
  '01100101111010000001011101011110111100000',
  '10100010010000000000010001010101101011011',
  '10111100110101010000011111100101101001001',
  '10111011001000000000100001101010111110011',
  '00111100100101010111010011110111010100010',
  '11111111111000000110000011001101111100011',
  '00110001011001111110000011101000011001001',
  '11100010000000100010111001101110001100111',
  '00110100010101110110010111110111001010000',
  '00111010001110101011000101100001111001000',
  '00111000101111111010111011101000111000101',
  '00001110011110011010100001100000000111111',
  '11001000100011101110111011101110100100010',
  '00010011100101010101110001010100011000100',
  '11110001110010101000100001001010111001000',
  '11101010111011000100001001100000111101011',
  '00110101110100011001011111101100010011011',
  '11000011101100000001110001011100011101000',
  '01001001000101010001111000111100010000111',
  '10001111000001000100010010101010110010011',
  '01110101000101010101110011001100111000010',
  '10111110110001100001111011011100111111011',
  '00000000100111100101111011000000100011101',
  '11111110100000101010100010000001101010011',
  '10000010101011110111011001011110100011000',
  '10111010111010101011111000001110111110001',
  '10111010000111111010111011101010000111001',
  '10111010110111011100110000100000100010111',
  '10000010110011101110011111110101100011010',
  '11111110111101010100110001011101111101011',
]

function parseRenderedGrid(markup: string): boolean[][] {
  const size = Number(markup.match(/viewBox="0 0 (\d+) (\d+)"/)?.[1])
  const path = markup.match(/<path d="([^"]*)"/)?.[1] ?? ''
  const grid = Array.from({ length: size }, () => new Array<boolean>(size).fill(false))
  for (const [, xRaw, yRaw, widthRaw] of path.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
    const x = Number(xRaw)
    const y = Number(yRaw)
    for (let i = 0; i < Number(widthRaw); i++) grid[y][x + i] = true
  }
  return grid
}

it('matches an independent version 6-L mask 0 QR vector', () => {
  const grid = encodeQr(VECTOR_LINK)
  expect(grid?.map((row) => row.map((dark) => (dark ? '1' : '0')).join(''))).toEqual(VECTOR_ROWS)
})

it('renders an accessible black-on-white SVG with a four-module quiet zone', () => {
  const markup = renderToStaticMarkup(createElement(SyncQr, { link: VECTOR_LINK }))
  expect(markup).toContain('role="img"')
  expect(markup).toContain('aria-label="Private sync QR code"')
  expect(markup).toContain('viewBox="0 0 49 49"')
  expect(markup).toContain('width="245" height="245"')
  expect(markup).toContain('style="max-width:100%;height:auto"')
  expect(markup).toContain('fill="#ffffff"')
  expect(markup).toContain('fill="#000000"')
  const rendered = parseRenderedGrid(markup)
  expect(rendered).toHaveLength(49)
  expect(rendered.slice(4, 45).map((row) => row.slice(4, 45).map((dark) => (dark ? '1' : '0')).join('')))
    .toEqual(VECTOR_ROWS)
  const quietCells = rendered.flatMap((row, r) => row.filter((_, c) => r < 4 || r >= 45 || c < 4 || c >= 45))
  expect(quietCells.every((dark) => !dark)).toBe(true)
})

it('accepts 134 bytes at the limit and shows copy fallback for longer links', () => {
  const prefix = 'https://ordinary.example/plan#share='
  const atLimit = prefix + 'a'.repeat(134 - prefix.length)
  expect(new TextEncoder().encode(atLimit)).toHaveLength(134)
  expect(encodeQr(atLimit)).not.toBeNull()
  expect(renderToStaticMarkup(createElement(SyncQr, { link: atLimit }))).toContain('<svg')

  const tooLong = atLimit + 'a'
  expect(encodeQr(tooLong)).toBeNull()
  const fallback = renderToStaticMarkup(createElement(SyncQr, { link: tooLong }))
  expect(fallback).toBe('<p>Link too long for QR. Copy the private link instead.</p>')
  expect(fallback).not.toContain('<svg')
})
