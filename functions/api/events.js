const origin='https://stiikyi-krok.pages.dev'
const events=new Set(['visit','start','finish','pdf','contact'])

export async function onRequest({request,env}) {
  const enabled=new URL(request.url).origin===origin && env.CRM_STATS==='true' && !!env.TELEGRAM_DB
  if (request.method==='GET') return Response.json({enabled},{headers:{'Cache-Control':'no-store'}})
  if (!enabled || request.method!=='POST' || request.headers.get('Origin')!==origin)
    return new Response(null,{status:403})
  if (!request.headers.get('Content-Type')?.startsWith('text/plain') ||
      !/^([1-9]|1[0-6])$/.test(request.headers.get('Content-Length')||'')) return new Response(null,{status:400})
  const event=await request.text()
  if (!events.has(event)) return new Response(null,{status:400})
  await env.TELEGRAM_DB.prepare(`INSERT INTO crm_counts(day,event) VALUES(date('now'),?)
    ON CONFLICT(day,event) DO UPDATE SET hits=hits+1`).bind(event).run()
  return new Response(null,{status:204})
}
