// The real esptool-js behind setUpBoard(). Kept in its own module (and NOT
// re-exported from board/index.ts) so it lands in a separate chunk that only
// loads when Set Up My Board runs.
import { ESPLoader, Transport as EsptoolTransport } from 'esptool-js'
import type { FlasherDeps, LoaderLike } from './flasher'

export const esptoolDeps: FlasherDeps = {
  createTransport: (port) => new EsptoolTransport(port, false),
  createLoader: (o) =>
    new ESPLoader({
      transport: o.transport as EsptoolTransport,
      baudrate: o.baudrate,
      romBaudrate: o.romBaudrate,
      terminal: o.terminal,
    }) as unknown as LoaderLike,
}
