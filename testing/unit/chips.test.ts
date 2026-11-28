import { describe, expect, it } from 'vitest'
import { ROM_LIST } from 'esptool-js/lib/targets/index.js'
import { matchEsptoolChip, matchUnameMachine } from '../../frontend/src/board/chips'
import { profiles } from './support'

const P = profiles()

describe('esptool chip name -> profile', () => {
  it('matches the four supported chips exactly', () => {
    expect(matchEsptoolChip('ESP32', P)?.id).toBe('esp32')
    expect(matchEsptoolChip('ESP32-S3', P)?.id).toBe('esp32s3')
    expect(matchEsptoolChip('ESP32-C3', P)?.id).toBe('esp32c3')
    expect(matchEsptoolChip('ESP32-C6', P)?.id).toBe('esp32c6')
  })

  it('refuses look-alikes', () => {
    for (const n of ['ESP32-S2', 'ESP32-C61', 'ESP32-S31', 'ESP32-H2', 'ESP32-P4', 'ESP32-C2', 'ESP32-C5', 'ESP8266', '']) {
      expect(matchEsptoolChip(n, P)).toBeNull()
    }
  })

  it('every CHIP_NAME in the installed esptool-js maps to exactly the right profile or none', () => {
    const names = ROM_LIST.map((r) => r.CHIP_NAME)
    expect(names).toEqual(expect.arrayContaining(['ESP32', 'ESP32-S3', 'ESP32-C3', 'ESP32-C6']))
    const supported = names.filter((n) => matchEsptoolChip(n, P))
    expect(supported.sort()).toEqual(['ESP32', 'ESP32-C3', 'ESP32-C6', 'ESP32-S3'])
  })
})

describe('os.uname().machine -> profile', () => {
  // HAND-BUILT strings in the ESP32 port's "<board> with <chip>" format. Confirm on hardware.
  it('reads the chip after "with"', () => {
    expect(matchUnameMachine('Generic ESP32 module with ESP32', P)?.id).toBe('esp32')
    expect(matchUnameMachine('Generic ESP32S3 module with ESP32S3', P)?.id).toBe('esp32s3')
    expect(matchUnameMachine('Generic ESP32S3 module with Octal-SPIRAM with ESP32S3', P)?.id).toBe('esp32s3')
    expect(matchUnameMachine('ESP32C3 module with ESP32C3', P)?.id).toBe('esp32c3')
    expect(matchUnameMachine('ESP32C6 module with ESP32C6', P)?.id).toBe('esp32c6')
  })

  it('an "ESP32S3" string must not match plain ESP32', () => {
    expect(matchUnameMachine('ESP32S3', P)?.id).toBe('esp32s3')
    expect(matchUnameMachine('Generic ESP32 board with ESP32S3', P)?.id).toBe('esp32s3')
  })

  it('unknown chips return null', () => {
    for (const m of ['Generic ESP32S2 module with ESP32S2', 'ESP32C61 module with ESP32C61', 'ESP32P4 module with ESP32P4', 'linux [GCC 12.2.0] version', '']) {
      expect(matchUnameMachine(m, P)).toBeNull()
    }
  })
})
