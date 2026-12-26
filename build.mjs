import { readFile } from 'node:fs/promises'
import { build } from 'esbuild'

const { version } = JSON.parse(await readFile('package.json', 'utf8'))
const license = await readFile('node_modules/chess.js/LICENSE', 'utf8')
const header = `// ==UserScript==
// @name         Lichess 局面を ChatGPT に相談
// @namespace    lichess-chatgpt
// @version      ${version}
// @description  解析盤・パズル・公式 AI 戦の局面から日本語の質問文をコピーします。
// @match        https://lichess.org/*
// @noframes
// @run-at       document-start
// @grant        unsafeWindow
// @grant        GM_setClipboard
// ==/UserScript==`

await build({
  entryPoints: ['src/main.ts'],
  outfile: 'dist/lichess-chatgpt.user.js',
  bundle: true,
  format: 'iife',
  target: ['chrome110', 'firefox115'],
  charset: 'utf8',
  legalComments: 'none',
  banner: { js: header },
  footer: { js: `/* chess.js\n${license.trim()}\n*/` },
})
