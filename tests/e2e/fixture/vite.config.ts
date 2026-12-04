import boiler from '@spunto/boiler/vite'
import { defineConfig } from 'vite'

// /elsewhere stands for the pages of a server the app is mounted in.
export default defineConfig({ plugins: [boiler({ reload: ['/elsewhere'] })] })
