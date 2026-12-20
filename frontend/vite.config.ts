import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/*
 * O que a página pode carregar: só o próprio app, o botão do Google e a verificação contra robôs da Cloudflare. Se um
 * script de fora entrar por alguma brecha, o navegador não o executa nem deixa mandar dados para outro endereço.
 * - img-src https: as fotos vêm do endereço do armazenamento (S3), que muda por ambiente.
 * - style-src 'unsafe-inline': o botão do Google e as animações criam <style> na hora.
 * frame-ancestors não funciona em <meta>: é cabeçalho da hospedagem (README).
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' https://accounts.google.com/gsi/client https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://accounts.google.com/gsi/",
  'frame-src https://accounts.google.com/gsi/ https://challenges.cloudflare.com',
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ')

/** Só no build: em desenvolvimento o Vite injeta scripts na página. */
const csp: Plugin = {
  name: 'fretai-csp',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
  ],
}

// Em desenvolvimento a API Spring roda em :8080. O proxy evita configurar CORS no backend:
// o navegador fala só com o Vite, e o Vite repassa /api para a API.
export default defineConfig({
  plugins: [react(), csp],
  server: {
    proxy: {
      '/api': process.env.FRETAI_API ?? 'http://localhost:8080',
    },
  },
})
