import http from 'node:http';
http.createServer((req,res)=>{
  const p = new URL(req.url,'http://localhost').searchParams;
  if (!/^\d+$/.test(p.get('port')) || !/^[A-F0-9-]+$/.test(p.get('state'))) return res.writeHead(400).end();
  setTimeout(()=>res.writeHead(302,{location:'http://127.0.0.1:'+p.get('port')+'/auth/callback?code=example&state='+p.get('state')}).end(),1200);
}).listen(19191,'127.0.0.1');
