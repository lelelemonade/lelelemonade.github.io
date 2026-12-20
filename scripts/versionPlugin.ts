import { execSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'

export type AppVersionInfo = {
  version: string
  builtAt: string
}

function resolveBuildVersion(): string {
  const fromCi = process.env.GITHUB_SHA?.trim()
  if (fromCi) return fromCi.slice(0, 12)

  try {
    return execSync('git rev-parse --short HEAD', {
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim()
  } catch {
    return `local-${Date.now().toString(36)}`
  }
}

/**
 * Emits dist/version.json and bakes __APP_VERSION__ into the client bundle
 * so installed iOS web apps can detect a newer deploy and hard-reload.
 */
export function versionPlugin(): Plugin {
  let outDir = 'dist'
  let version = 'dev'
  let builtAt = new Date().toISOString()

  return {
    name: 'app-version',
    config() {
      version = resolveBuildVersion()
      builtAt = new Date().toISOString()
      return {
        define: {
          __APP_VERSION__: JSON.stringify(version),
        },
      }
    },
    configResolved(config) {
      outDir = config.build.outDir
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0]
        if (path !== '/version.json') {
          next()
          return
        }
        const body = JSON.stringify({ version, builtAt } satisfies AppVersionInfo)
        res.setHeader('Content-Type', 'application/json')
        res.setHeader('Cache-Control', 'no-store')
        res.end(body)
      })
    },
    closeBundle() {
      const body = JSON.stringify({ version, builtAt } satisfies AppVersionInfo, null, 2)
      writeFileSync(join(outDir, 'version.json'), `${body}\n`)
    },
  }
}
