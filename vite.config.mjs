import { defineConfig } from 'vite';

export default defineConfig({ base: './',build:{rollupOptions:{input:{main:'index.html',tools:'tool-window.html',styleDemo:'dev/style-demo.html'}}} });
