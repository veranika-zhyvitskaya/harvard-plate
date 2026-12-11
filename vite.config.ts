/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Сайт публикуется на https://<логин>.github.io/harvard-plate/
export default defineConfig({
  base: '/harvard-plate/',
  plugins: [react()],
  test: {
    include: ['tests/**/*.test.ts'],
  },
})
