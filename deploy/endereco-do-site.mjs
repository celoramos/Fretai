// Põe o domínio no site: liga o botão "Criar conta" e a imagem que o WhatsApp mostra ao compartilhar.
// Uso: node endereco-do-site.mjs <index.html> <dominio>
import { readFileSync, writeFileSync } from 'node:fs'

const [arquivo, dominio] = process.argv.slice(2)
if (!dominio) throw new Error('Falta o domínio.')

let html = readFileSync(arquivo, 'utf8')
function troca(de, para, oQue) {
  if (html.split(de).length !== 2) throw new Error(`Não achei no site ${oQue}. O index.html mudou?`)
  html = html.replace(de, () => para)
}

troca("const APP = ''", `const APP = 'https://app.${dominio}'`, 'o endereço do app')
const inicio = html.indexOf('<!-- Falta o endereço do site')
const fim = html.indexOf('-->', inicio)
if (inicio < 0 || fim < 0) throw new Error('Não achei no site as tags de compartilhamento. O index.html mudou?')
const tags = html.slice(html.indexOf('\n', inicio) + 1, fim).replaceAll('https://ENDERECO/', `https://${dominio}/`)
html = html.slice(0, inicio) + tags.trimEnd() + html.slice(fim + 3)
if (html.includes('ENDERECO')) throw new Error('Sobrou ENDERECO no site.')

writeFileSync(arquivo, html)
