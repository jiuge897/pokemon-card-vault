const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto')
const local=require('node:module').createRequire(path.resolve('package.json'))
const esbuild=local('esbuild')
const vault=local('./package.json').name==='pokevault'
const routes=vault?['prices','pack-price','pokemon-center','pokemon-sets']:['research']
const dir='seoul-build'
const web=dir+'/public'
async function main(){
  fs.mkdirSync(web,{recursive:true})
  fs.cpSync('public',web,{recursive:true})
  const js=await esbuild.build({
    stdin:{contents:"import {createRoot} from 'react-dom/client'; import App from './app/page'; createRoot(document.getElementById('root')).render(<App/>);",resolveDir:process.cwd(),loader:'tsx'},
    jsx:'automatic',bundle:true,minify:true,write:false,target:'es2022',
    define:{'process.env.NODE_ENV':'"production"'}
  })
  function asset(bytes,ext){
    const file='app-'+crypto.createHash('sha256').update(bytes).digest('hex').slice(0,12)+'.'+ext
    fs.writeFileSync(web+'/'+file,bytes)
    return file
  }
  const script=asset(js.outputFiles[0].contents,'js')
  const result=await local('postcss')([local('@tailwindcss/postcss')()]).process(fs.readFileSync('app/globals.css','utf8'),{from:'app/globals.css',to:web+'/app.css'})
  const css=asset(result.css+':root{--font-sans-ui:system-ui,"Microsoft YaHei",sans-serif;--font-geist-mono:monospace}','css')
  fs.writeFileSync(web+'/index.html','<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="/favicon.svg"><title>'+(vault?'PokeVault':'择卡 Cardwise · 每一笔，都刷对卡')+'</title><link rel="stylesheet" href="/'+css+'"></head><body class="antialiased"><div id="root"></div><script defer src="/'+script+'"></script></body></html>')
  const entry='const routes=new Map(['+routes.map(r=>'["/api/'+r+'",require("./app/api/'+r+'/route.ts")]').join(',')+']);\n'+fs.readFileSync(path.join(__dirname,'runtime.cjs'),'utf8')
  await esbuild.build({stdin:{contents:entry,resolveDir:process.cwd()},platform:'node',target:'node22',bundle:true,outfile:dir+'/api.cjs'})
  console.log(script,css,routes)
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
