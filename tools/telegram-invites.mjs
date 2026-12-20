import {randomBytes, createHash} from 'node:crypto'
import {mkdirSync, writeFileSync, readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const directory=fileURLToPath(new URL('../.scratch/telegram-invites/',import.meta.url))
const slots=['owner','father']
const secrets=slots.map(()=>randomBytes(32).toString('base64url'))
mkdirSync(new URL('../.scratch/',import.meta.url),{recursive:true})
// Refuse to overwrite any existing invitations.
mkdirSync(directory,{mode:0o700})
const write=(name,body)=>writeFileSync(directory+name,body,{mode:0o600,flag:'wx'})
const rows=slots.map((slot,i)=>{
  const digest=createHash('sha256').update(secrets[i]).digest('hex')
  return "('"+slot+"','"+digest+"',unixepoch()+30*86400)"
})
const schema=readFileSync(new URL('./telegram.sql',import.meta.url),'utf8')
write('setup.sql',schema+'\nINSERT INTO telegram_slots(slot,invite_hash,expires_at) VALUES\n'+rows.join(',\n')+';\n')
slots.forEach((slot,i)=>write(slot+'.txt','https://stiikyi-krok.pages.dev/connect#'+secrets[i]+'\n'))
console.log('Prepared two private invitations. Activate with setup.sql on an empty database before sharing.')
