const http=require('node:http')
let active=0
http.createServer({requestTimeout:15000},async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store')
  const finish=code=>{res.statusCode=code;res.end()}
  if(req.url==='/health'||req.url==='/api/health')return res.end(process.env.RELEASE||'local')
  if(active>=12)return finish(429)
  active++
  try{
    const url=new URL(req.url,'http://localhost')
    const route=routes.get(url.pathname)
    if(!route)return finish(404)
    if(!['GET','POST'].includes(req.method)||typeof route[req.method]!=='function')return finish(405)
    const chunks=[]
    let size=0
    for await(const chunk of req){
      size+=chunk.length
      if(size>262144)return finish(413)
      chunks.push(chunk)
    }
    const response=await route[req.method](new Request(url,{method:req.method,headers:{'content-type':'application/json'},body:req.method==='POST'?Buffer.concat(chunks):undefined}))
    res.statusCode=response.status
    res.setHeader('Content-Type',response.headers.get('content-type')||'application/json')
    res.end(Buffer.from(await response.arrayBuffer()))
  }catch{finish(502)}finally{active--}
}).listen(8080,'0.0.0.0')
