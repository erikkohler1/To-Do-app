import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/**
 * Writes dist/sw.js after every production build. The service worker
 * pre-caches every built file so the installed app opens instantly (and
 * offline). The cache name includes a hash of the built files, so each new
 * deploy gets a fresh cache and old ones are cleaned up automatically.
 */
function serviceWorker(): Plugin {
  let outDir = 'dist'
  let root = '.'
  return {
    name: 'task-tracker-service-worker',
    apply: 'build',
    configResolved(config) {
      root = config.root
      outDir = resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      const files: string[] = []
      const walk = (dir: string) => {
        for (const name of readdirSync(dir)) {
          const full = join(dir, name)
          if (statSync(full).isDirectory()) walk(full)
          else files.push('/' + relative(outDir, full).split('\\').join('/'))
        }
      }
      walk(outDir)
      const precache = files
        .filter((f) => f !== '/sw.js' && !f.endsWith('.map') && f !== '/vercel.json')
        .sort()
      const hash = createHash('sha256')
      for (const file of precache) hash.update(file).update(readFileSync(join(outDir, file)))
      const version = hash.digest('hex').slice(0, 12)
      const template = readFileSync(resolve(root, 'scripts/sw-template.js'), 'utf8')
      const source = template
        .replace('__VERSION__', JSON.stringify(version))
        .replace('__PRECACHE__', JSON.stringify(precache))
      writeFileSync(join(outDir, 'sw.js'), source)
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), serviceWorker()],
  server: {
    port: 5173,
  },
  build: {
    rolldownOptions: {
      output: {
        // Libraries go in their own files: they rarely change, so phones keep
        // them cached across app updates.
        codeSplitting: {
          groups: [
            { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/ },
            { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|scheduler|cookie|set-cookie-parser)[\\/]/ },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    restoreMocks: true,
  },
})
