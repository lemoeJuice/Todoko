import { execSync } from 'child_process'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'

function resolveBasePath(): string {
  const explicitBase = process.env.VITE_BASE_PATH
  if (explicitBase !== undefined) {
    const trimmed = explicitBase.replace(/^\/+|\/+$/g, '')
    return trimmed ? `/${trimmed}/` : '/'
  }

  const repository = process.env.GITHUB_REPOSITORY
  if (process.env.GITHUB_ACTIONS && repository) {
    const [owner, repo] = repository.split('/')
    if (owner && repo) {
      if (repo.toLowerCase() === `${owner.toLowerCase()}.github.io`) {
        return '/'
      }
      return `/${repo}/`
    }
  }

  return '/'
}

let commitHash = ''
try {
  commitHash = execSync('git rev-parse --short HEAD').toString().trim()
} catch {
  commitHash = process.env.GITHUB_SHA?.slice(0, 7) || 'dev'
}

const buildTime = `${new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false
}).format(new Date()).replace(/\//g, '-')} (UTC+8)`

export default defineConfig({
  base: resolveBasePath(),
  define: {
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version || '0.1.0'),
    __COMMIT_HASH__: JSON.stringify(commitHash),
    __BUILD_TIME__: JSON.stringify(buildTime)
  },
  plugins: [
    vue(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png'],
      manifest: {
        name: 'Todoko 待办清单',
        short_name: 'Todoko',
        description: '轻量、离线优先的个人待办胶囊清单',
        theme_color: '#f5fbf8',
        background_color: '#f5fbf8',
        lang: 'zh-CN',
        display: 'standalone',
        start_url: './',
        scope: './',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      },
      workbox: {
        cleanupOutdatedCaches: true,
        globPatterns: ['**/*.{js,css,html,svg,ico,png,woff2}']
      }
    })
  ]
})
