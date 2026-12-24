/// <reference types="vite/client" />
declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<object, object, unknown>
  export default component
}

/** App version from package.json, injected by Vite at build time */
declare const __APP_VERSION__: string
/** When this build was made (ISO 8601, UTC), injected by Vite */
declare const __BUILD_TIME__: string
