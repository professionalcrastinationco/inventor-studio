import { describe, expect, it } from 'vitest'
import { OutputBuffer, extractNumber } from '../../frontend/src/board/outputBuffer'
import { fixture } from './support'

describe('OutputBuffer', () => {
  it('splits \\r\\n across chunks', () => {
    const b = new OutputBuffer()
    b.append('hel')
    b.append('lo\r')
    b.append('\nworld\r\npart')
    expect(b.lines()).toEqual(['hello', 'world', 'part'])
  })

  it('keeps only the last 500 lines', () => {
    const b = new OutputBuffer()
    for (let i = 0; i < 1200; i++) b.append(`line ${i}\r\n`)
    const l = b.lines()
    expect(l.length).toBe(500)
    expect(l[0]).toBe('line 700')
    expect(l.at(-1)).toBe('line 1199')
  })

  it('hides board chatter (soft reboot, banner, prompt) by default', () => {
    const b = new OutputBuffer()
    b.append(fixture('hand-built/esp32-run-stopped.txt'))
    expect(b.lines()).toEqual(['12', '40', '512', 'Traceback (most recent call last):', '  File "main.py", line 9, in <module>', 'KeyboardInterrupt: '])
  })

  it('can show everything', () => {
    const b = new OutputBuffer({ hideBoardNoise: false })
    b.append('MPY: soft reboot\r\n>>> ')
    expect(b.lines()).toEqual(['MPY: soft reboot', '>>> '])
  })

  it('appendLine and clear', () => {
    const b = new OutputBuffer()
    b.append('half')
    b.appendLine('Stopped.')
    expect(b.lines()).toEqual(['half', 'Stopped.'])
    b.clear()
    expect(b.lines()).toEqual([])
    expect(b.series()).toEqual([])
  })

  it('notifies subscribers', () => {
    const b = new OutputBuffer()
    let n = 0
    b.subscribe(() => n++)
    b.append('x\r\n')
    b.clear()
    expect(n).toBe(2)
  })
})

describe('Show Graph numbers', () => {
  it('extractNumber takes only lines that are one number', () => {
    expect(extractNumber('512')).toBe(512)
    expect(extractNumber('  -3.5 ')).toBe(-3.5)
    expect(extractNumber('1e3')).toBe(1000)
    expect(extractNumber('.5')).toBe(0.5)
    expect(extractNumber('Code: 0xc')).toBeNull()
    expect(extractNumber('12 cm')).toBeNull()
    expect(extractNumber('')).toBeNull()
    expect(extractNumber('nan')).toBeNull()
    expect(extractNumber('0x1F')).toBeNull()
  })

  it('collects numbers printed one per line, last 200, skipping text', () => {
    const b = new OutputBuffer()
    b.append('Turn the knob!\r\n')
    for (let i = 0; i < 300; i++) b.append(`${i}\r\n`)
    b.append('done\r\n')
    const s = b.series()
    expect(s.length).toBe(200)
    expect(s[0]).toBe(100)
    expect(s.at(-1)).toBe(299)
  })

  it('does not count a number until its line ends', () => {
    const b = new OutputBuffer()
    b.append('51')
    expect(b.series()).toEqual([])
    b.append('2\r\n')
    expect(b.series()).toEqual([512])
  })
})
