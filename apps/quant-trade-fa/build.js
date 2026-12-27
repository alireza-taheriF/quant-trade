import {build} from 'esbuild'
import {readFileSync as read,cpSync,mkdirSync,writeFileSync as write} from 'node:fs'
mkdirSync('dist/server',{recursive:true})
for (let d of ['.openai','drizzle']) cpSync(d,'dist/'+d,{recursive:true})
let app=(await build({entryPoints:['src/app.js'],bundle:true,write:false,format:'iife',minify:true})).outputFiles[0].text
const font=read('node_modules/@fontsource-variable/vazirmatn/files/vazirmatn-arabic-wght-normal.woff2').toString('base64')
const page=read('src/index.html','utf8').replace('/*STYLE*/',()=>read('src/style.css','utf8')).replace('FONTDATA',font).replace('/*APP*/',()=>app.replaceAll('</script>','<\\/script>'))
await build({entryPoints:['src/worker.js'],define:{RESEARCH:read('src/research.json','utf8'),SCENARIOS:read('src/scenarios.json','utf8'),SITE_PAGE:JSON.stringify(page)},bundle:true,format:'esm',target:'es2022',outfile:'dist/server/index.js'})
