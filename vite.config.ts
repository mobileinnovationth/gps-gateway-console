import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import vuetify from 'vite-plugin-vuetify'
import pkg from './package.json' with { type: 'json' }

/**
 * Every Vuetify component, pre-bundled when the dev server starts. Components are auto-imported,
 * so otherwise Vite finds them only when a page first uses them, re-bundles and reloads the
 * browser, which cancels the navigation (the page "won't open" the first time).
 */
const vuetifyComponents = [
  // Only what vuetify/components exports (some folders, e.g. VOverflowBtn, are unfinished and fail to bundle)
  ...readFileSync(new URL('./node_modules/vuetify/lib/components/index.js', import.meta.url), 'utf8').matchAll(
    /^export \* from "\.\/(V\w+)\//gm,
  ),
].map((m) => `vuetify/components/${m[1]}`)

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd())
  return {
    plugins: [vue(), vuetify({ autoImport: true })],
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
      __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
    },
    optimizeDeps: { include: [...vuetifyComponents, 'vuetify/directives'] },
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    // Hide Rolldown's "[PLUGIN_TIMINGS]" notice: Vue and CSS plugins always dominate this short build
    build: { rolldownOptions: { checks: { pluginTimings: false } } },
    // host: true = listen on every network interface, so phones on the same Wi-Fi can open it
    preview: { host: true, port: 3000 },
    server: {
      host: true,
      port: 3000,
      proxy: env.VITE_API_PROXY_TARGET
        ? {
            // '/api/' with the slash: a bare '/api' prefix would also catch app pages such as /api-something
            '/api/': {
              target: env.VITE_API_PROXY_TARGET,
              changeOrigin: true,
              // The API rejects (403) any request carrying an Origin header it doesn't allow,
              // and browsers always send one on POST, so drop it when proxying.
              configure: (proxy) => proxy.on('proxyReq', (req) => req.removeHeader('origin')),
            },
          }
        : undefined,
    },
  }
})
