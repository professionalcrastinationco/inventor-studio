import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import fs from 'node:fs'
import { ensureIcon, ensureWebImage, ICON_SIZES, webNameFor, WEB_IMAGE_EXT } from './development/web-images.ts'

const repoRoot = path.dirname(fileURLToPath(import.meta.url))
const contentDir = path.join(repoRoot, 'content')
const imagesDir = path.join(contentDir, 'images')
const heroMaster = path.join(imagesDir, 'esp32_hero.png')
const outDir = path.join(repoRoot, 'dist')
/** Converted images (gitignored). Safe to delete: it is rebuilt on demand. */
const cacheDir = path.join(repoRoot, '.cache', 'web-images')

const MIME: Record<string, string> = {
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.py': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
}

const isMasterImage = (file: string) => path.dirname(file) === imagesDir && path.extname(file).toLowerCase() === '.png'

function serveFile(res: import('node:http').ServerResponse, file: string) {
  res.setHeader('Content-Type', MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream')
  res.setHeader('Cache-Control', 'no-cache')
  fs.createReadStream(file).pipe(res)
}

/**
 * The content pack lives in /content at the repo root and is loaded by the app
 * at runtime. In dev this serves it at /content/ (making WebP copies of the
 * images on request); at build it is copied to dist/content/ with the PNG
 * masters swapped for their WebP copies, so a new project only needs new
 * content files. Also makes the app icons from the hero render.
 */
function contentFolder(): Plugin {
  return {
    name: 'inventor-studio-content',
    configureServer(server) {
      // Dev and `npm run preview` share port 20030. If a browser kept the built
      // site's service worker from a preview visit, this replacement removes
      // it on the next dev visit, so dev never shows a stale cached build.
      server.middlewares.use('/sw.js', (_req, res) => {
        res.setHeader('Content-Type', 'text/javascript')
        res.setHeader('Cache-Control', 'no-cache')
        res.end(
          "self.addEventListener('install', () => self.skipWaiting());\n" +
            "self.addEventListener('activate', (e) => e.waitUntil(self.registration.unregister()" +
            '.then(() => caches.keys()).then((keys) => Promise.all(keys.map((k) => caches.delete(k))))' +
            '.then(() => self.clients.matchAll()).then((cs) => cs.forEach((c) => c.navigate(c.url)))));\n',
        )
      })
      server.middlewares.use('/content', async (req, res, next) => {
        try {
          const urlPath = decodeURIComponent((req.url ?? '/').split('?')[0] ?? '/')
          let file = path.normalize(path.join(contentDir, urlPath))
          if (!file.startsWith(contentDir + path.sep)) {
            res.statusCode = 403
            res.end('Forbidden')
            return
          }
          // images/x.webp -> WebP copy of the master images/x.png
          if (path.dirname(file) === imagesDir && path.extname(file) === WEB_IMAGE_EXT) {
            const master = file.slice(0, -WEB_IMAGE_EXT.length) + '.png'
            if (fs.existsSync(master)) file = await ensureWebImage(master, cacheDir)
          }
          if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
            res.statusCode = 404
            res.end('Not found')
            return
          }
          serveFile(res, file)
        } catch (err) {
          next(err)
        }
      })
      server.middlewares.use('/icons', async (req, res, next) => {
        try {
          const m = /^\/icon-(\d+)\.png$/.exec((req.url ?? '').split('?')[0] ?? '')
          const size = m ? Number(m[1]) : NaN
          if (!(ICON_SIZES as readonly number[]).includes(size)) return next()
          serveFile(res, await ensureIcon(heroMaster, cacheDir, size))
        } catch (err) {
          next(err)
        }
      })
    },
    // writeBundle (not closeBundle): the files must be on disk before the
    // PWA plugin lists dist/ for the offline cache in its closeBundle.
    writeBundle: {
      sequential: true,
      async handler() {
        const destContent = path.join(outDir, 'content')
        fs.cpSync(contentDir, destContent, { recursive: true, filter: (src) => !isMasterImage(src) })
        const masters = fs.readdirSync(imagesDir).filter((f) => f.toLowerCase().endsWith('.png'))
        await Promise.all(
          masters.map(async (name) => {
            const web = await ensureWebImage(path.join(imagesDir, name), cacheDir)
            fs.copyFileSync(web, path.join(destContent, 'images', webNameFor(name)))
          }),
        )
        fs.mkdirSync(path.join(outDir, 'icons'), { recursive: true })
        for (const size of ICON_SIZES) {
          fs.copyFileSync(await ensureIcon(heroMaster, cacheDir, size), path.join(outDir, 'icons', `icon-${size}.png`))
        }
      },
    },
  }
}

export default defineConfig({
  root: path.join(repoRoot, 'frontend'),
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    contentFolder(),
    VitePWA({
      // Never active in dev (it confuses testing). The build registers it from main.tsx.
      devOptions: { enabled: false },
      injectRegister: false,
      // A new deploy installs in the background and takes over at once. The
      // page reloads itself only when it is safe (see frontend/src/updateGate.ts).
      registerType: 'autoUpdate',
      includeManifestIcons: false,
      manifest: {
        name: 'Inventor Studio',
        short_name: 'Inventor Studio',
        description: 'Build, wire and code ESP32 projects, one step at a time.',
        lang: 'en',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#F7F5EF',
        theme_color: '#0F1B3D',
        icons: ICON_SIZES.map((size) => ({ src: `icons/icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose: 'any' })),
      },
      workbox: {
        // Everything the site uses: app shell, content (JSON, maps, code),
        // WebP images, fonts, helper files and the MicroPython firmware.
        globPatterns: ['**/*.{html,js,css,woff2,json,svg,py,webp,png,bin}', 'helpers/**/*', 'firmware/MICROPYTHON_LICENSE'],
        // The firmware files are 1.7 to 2.0 MB; the default limit (2 MiB) would
        // silently leave some out.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        // Hash routing: index.html is the only page (also for ?board=... links).
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        // autoUpdate: a new worker takes over at once (the plugin only sets
        // these itself when it injects the register script, which we don't).
        skipWaiting: true,
        clientsClaim: true,
      },
    }),
  ],
  build: {
    outDir,
    emptyOutDir: true,
  },
  server: {
    port: 20030,
    strictPort: true,
  },
  preview: {
    port: 20030,
    strictPort: true,
  },
})
