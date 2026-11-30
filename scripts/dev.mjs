import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
process.chdir(resolve(dirname(fileURLToPath(import.meta.url)),'..'));
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
const args=process.argv.slice(2);const ix=args.indexOf('--port');const port=ix>=0?args[ix+1]:(process.env.PORT||'3000');
const python=existsSync('.venv/bin/python')?'.venv/bin/python':(existsSync('.venv/Scripts/python.exe')?'.venv/Scripts/python.exe':'python3');
const p=spawn(python,['-m','uvicorn','backend.app:app','--host','0.0.0.0','--port',port],{stdio:'inherit'});p.on('exit',c=>process.exit(c||0));for(const s of ['SIGTERM','SIGINT'])process.on(s,()=>p.kill(s));
