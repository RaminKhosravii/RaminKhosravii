import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// CI renders the README and paired SVG cards from the current branch configuration.

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(await readFile(join(root, 'profile/config.json'), 'utf8'));
let live = null;
try { live = JSON.parse(await readFile(join(root, 'profile/data/github.json'), 'utf8')); } catch {}
const data = live || cfg.sampleData;
const sample = !live;
const out = join(root, 'profile/cards');
await mkdir(out, { recursive: true });

const themes = {
  light: { bg:'#FBF3EC', panel:'#FFF9F5', border:'#EAD3CC', text:'#1E0B0C', muted:'#7A5E5A', accent:'#E1141A', cells:['#F1E2DD','#F7C6BF','#F08A80','#E1141A','#9A0B10'] },
  dark: { bg:'#140A0B', panel:'#1B0E10', border:'#2E1A1C', text:'#FBF3EC', muted:'#A98F8B', accent:'#FF5A5E', cells:['#24100F','#5A0D12','#9A1218','#E1141A','#FF5A5E'] }
};
const esc = s => String(s ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const text = (x,y,s,size=16,color='var(--text)',weight=500,extra='') => `<text x="${x}" y="${y}" font-family="JetBrains Mono,monospace" font-size="${size}" font-weight="${weight}" fill="${color}" ${extra}>${esc(s)}</text>`;
const rect = (x,y,w,h,fill='var(--panel)',r=8,extra='') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${extra}/>`;
let activeTheme;\nfunction shell(w,h,content) {\n  const t = activeTheme;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img"><title>Animated GitHub profile card</title><style>
    :root{--bg:${t.bg};--panel:${t.panel};--border:${t.border};--text:${t.text};--muted:${t.muted};--accent:${t.accent}}
    .panel{fill:var(--bg);stroke:var(--border);stroke-width:2}
    .pulse{animation:pulse 9s ease-in-out infinite;transform-box:fill-box;transform-origin:center}
    .fade{animation:fade 9s ease-in-out infinite}
    @keyframes pulse{0%,8%{opacity:.2;transform:scale(.88)}25%,78%{opacity:1;transform:scale(1)}100%{opacity:.2;transform:scale(.88)}}
    @keyframes fade{0%,12%{opacity:0}28%,78%{opacity:1}100%{opacity:0}}
    @media(prefers-reduced-motion:reduce){.pulse,.fade{animation:none!important;opacity:1!important;transform:none!important}}
  </style><rect x="1" y="1" width="${w-2}" height="${h-2}" rx="18" class="panel"/>${content}</svg>`;
}
function sampleTag(t,w){return sample?text(w-24,28,'SAMPLE DATA',10,t.muted,700,'text-anchor="end" letter-spacing="1.4"'):'';}
function makeGrid(t,x,y,cols,rows,size,gap,vals=[]){
  let s='',i=0; for(let r=0;r<rows;r++)for(let c=0;c<cols;c++,i++){
    const v=vals[i]??((i*7)%5===0?1:0);
    s+=rect(x+c*(size+gap),y+r*(size+gap),size,size,t.cells[Math.min(4,v)],2,`class="pulse" style="animation-delay:${(i%48)*.025}s"`);
  } return s;
}
function pixelName(name,t){
  const rows=['01110 10001 10001 11111 10001 10001 10001','10001 11001 10101 10011 10101 10011 10001','11110 10001 10001 11110 10100 10010 10001','11111 00100 00100 00100 00100 00100 11111'];
  let s='',x=0; for(const ch of name){const g=ch==='A'?rows[0]:ch==='N'?rows[1]:ch==='R'?rows[2]:rows[3];const bits=g.split(' ');bits.forEach((line,r)=>[...line].forEach((b,c)=>{if(b==='1')s+=rect(0+x*10+c*9,0+r*9,7,7,t.accent,1,'class="pulse"');}));x+=6;}return s;
}
function cardHeader(t){
  const c=rect(44,42,356,330,t.panel,16,`stroke="var(--border)"`)+makeGrid(t,54,52,40,36,7,1,[])+text(222,350,'ADD YOUR PORTRAIT',11,t.muted,700,'text-anchor="middle" letter-spacing="1.2"');
  return shell(1280,420,c+text(500,150,cfg.shortName,78,t.text,800)+text(504,210,cfg.role,17,t.text,500)+text(504,260,cfg.location,18,t.muted)+text(52,400,cfg.githubUsername,14,t.muted));
}
function cardAbout(t){
  let c=text(28,48,'ABOUT / ACTIVITY LOG',18,t.text,700)+sampleTag(t,1280);
  cfg.about.forEach((a,i)=>{const y=105+i*58;c+=rect(32,y-18,10,10,t.accent,5,'class="pulse"')+text(60,y,a.message,17,t.text)+text(1240,y,a.date,12,t.muted,500,'text-anchor="end"');});
  return shell(1280,340,c);
}
function cardStack(t){
  let c=text(28,42,'TECH STACK',18,t.text,700);
  cfg.stack.forEach((v,i)=>{const x=28+(i%8)*154,y=70+Math.floor(i/8)*126;const mark=v==='SQL Server'?rect(x+54,y+18,30,30,t.accent,15,'class="pulse"'):rect(x+54,y+18,30,30,t.accent,6,'class="pulse"');c+=rect(x,y,138,102,t.panel,12,`stroke="var(--border)"`)+mark+text(x+69,y+82,v,12,t.text,600,'text-anchor="middle"');});
  return shell(1280,460,c);
}
function cardStats(t){
  const vals=[['COMMITS',data.commits],['PULL REQUESTS',data.pullRequests],['ISSUES',data.issues],['STARS',data.stars],['REPOSITORIES',data.repos]];
  let c=text(26,40,'GITHUB ACTIVITY',16,t.text,700)+sampleTag(t,630);
  vals.forEach(([k,v],i)=>{const x=24+i*122,h=22+Math.log10(Number(v||0)+1)*62,y=190-h;c+=text(x+48,y-10,String(v??0),17,t.text,700,'text-anchor="middle"')+rect(x+15,y,66,h,t.cells[2+i%3],4,'class="pulse"')+text(x+48,218,k,9,t.muted,600,'text-anchor="middle"');});
  return shell(630,250,c);
}
function cardLanguages(t){
  const langs=(data.languages||[]).slice(0,5);let vals=[];langs.forEach((l,i)=>{for(let j=0;j<Math.round(l.percent);j++)vals.push(4-i%4);});
  let c=text(26,40,'LANGUAGE DISTRIBUTION',15,t.text,700)+sampleTag(t,630)+makeGrid(t,28,62,10,10,13,4,vals);
  langs.forEach((l,i)=>{const x=205+(i%2)*205,y=86+Math.floor(i/2)*38;c+=rect(x,y-11,9,9,t.cells[4-i%4],2)+text(x+17,y,l.name,12,t.text)+text(x+172,y,l.percent+'%',11,t.muted,500,'text-anchor="end"');});
  return shell(630,250,c);
}
function cardStreak(t){
  const days=data.contributionDays||Array.from({length:364},(_,i)=>({contributionCount:(i*7)%5}));
  const vals=days.map(d=>d.contributionCount===0?0:d.contributionCount<3?1:d.contributionCount<6?2:d.contributionCount<10?3:4);
  let c=text(30,42,'CONTRIBUTION CALENDAR',17,t.text,700)+sampleTag(t,1280)+makeGrid(t,32,70,53,7,14,5,vals);
  c+=text(940,120,String(data.contributions??0),36,t.text,700)+text(940,146,'TOTAL CONTRIBUTIONS',11,t.muted)+text(940,200,String(data.currentStreak??0)+' days',25,t.text,700)+text(940,222,'CURRENT STREAK',11,t.muted)+text(940,276,String(data.longestStreak??0)+' days',25,t.text,700)+text(940,298,'LONGEST STREAK',11,t.muted);
  return shell(1280,380,c);
}
function cardProjectTitle(t){return shell(1280,100,text(30,62,'SELECTED PROJECTS',22,t.text,700)+text(1250,62,'FOUR BUILDS · OPEN SOURCE',12,t.muted,500,'text-anchor="end"'));}
function cardProject(p,t){
  let c=text(24,42,p.name,19,t.text,700)+text(24,80,p.description,12,t.muted)+rect(24,112,9,9,t.accent,5)+text(42,122,p.language,12,t.text,600);
  p.tags.forEach((v,i)=>{c+=rect(24+i*112,150,100,25,t.bg,5,`stroke="var(--border)"`)+text(74+i*112,167,v,10,t.muted,500,'text-anchor="middle"');});
  return shell(630,205,c);
}
function cardLink(l,t){return shell(290,100,rect(28,28,34,34,t.accent,8)+text(78,59,l.label,15,t.text,700));}
function cardFooter(t){return shell(1280,120,text(30,46,'$ git push origin profile/animated-svg-dashboard',17,t.text,600)+makeGrid(t,30,66,54,1,15,5,Array.from({length:54},(_,i)=>i<43?3:0))+text(1250,98,'Everything up-to-date',14,t.muted,500,'text-anchor="end"'));}

const cards=[];
async function emit(id,w,h,fn,alt){for(const mode of ['light','dark']){
  activeTheme=themes[mode];\n  const svg=fn(activeTheme),name=id+'-'+mode+'.svg';
  await writeFile(join(out,name),svg);
  try{await sharp(Buffer.from(svg)).png().toBuffer();}catch(e){throw new Error(name+': '+e.message);}
  cards.push({id,mode,name,alt});
}}
await emit('header',1280,420,cardHeader,'Ramin Khosravi profile header');
await emit('about',1280,340,cardAbout,'About and activity log');
await emit('stack',1280,340,cardStack,'Technology stack');
await emit('stats',630,250,cardStats,'GitHub activity statistics');
await emit('languages',630,250,cardLanguages,'Programming language distribution');
await emit('streak',1280,380,cardStreak,'Contribution calendar and streak');
await emit('projects-heading',1280,100,cardProjectTitle,'Selected projects');
for(let i=0;i<cfg.projects.length;i++)await emit('project-'+(i+1),630,205,t=>cardProject(cfg.projects[i],t),cfg.projects[i].name);
for(let i=0;i<cfg.links.length;i++)await emit('link-'+(i+1),290,100,t=>cardLink(cfg.links[i],t),cfg.links[i].label);
await emit('footer',1280,120,cardFooter,'Terminal footer');

const pic=(id,alt)=>`<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${id}-dark.svg"><img src="profile/cards/${id}-light.svg" alt="${esc(alt)}" width="100%"></picture>`;
let md='<!-- Generated by profile/render.mjs. Edit profile/config.json, not this file. -->\n\n';
md+=pic('header','Ramin Khosravi profile header')+'\n\n'+pic('about','About and activity log')+'\n\n'+pic('stack','Technology stack')+'\n\n';
md+='<table><tr><td width="49%">\n\n'+pic('stats','GitHub activity stats')+'\n\n</td><td width="49%">\n\n'+pic('languages','Language distribution')+'\n\n</td></tr></table>\n\n';
md+=pic('streak','Contribution calendar and streak')+'\n\n'+pic('projects-heading','Selected projects')+'\n\n<table><tr>\n';
for(let i=0;i<2;i++)md+='<td width="49%">\n\n<a href="'+cfg.projects[i].url+'">'+pic('project-'+(i+1),cfg.projects[i].name)+'</a>\n\n</td>\n';
md+='</tr><tr>\n';for(let i=2;i<4;i++)md+='<td width="49%">\n\n<a href="'+cfg.projects[i].url+'">'+pic('project-'+(i+1),cfg.projects[i].name)+'</a>\n\n</td>\n';
md+='</tr></table>\n\n<table><tr>\n';for(let i=0;i<4;i++)md+='<td width="23%"><a href="'+cfg.links[i].url+'">'+pic('link-'+(i+1),cfg.links[i].label)+'</a></td>\n';
md+='</tr></table>\n\n'+pic('footer','Git terminal footer')+'\n';
md += `
---

## About Me

I'm a **Computer Engineering student** passionate about software development and technology. I enjoy turning ideas into practical applications, exploring new tools, and strengthening my engineering foundations. My interests span desktop development, web technologies, databases, and AI-powered software, with an emphasis on clean, maintainable, and secure solutions.

- 🎓 Studying **Computer Engineering**.
- 💻 Building desktop, web, and AI-powered applications.
- 🤖 Exploring local AI, document intelligence, and automation.
- 🐧 Learning and exploring Linux distributions: **Ubuntu, Kali Linux, Fedora, and Arch Linux**.
- 📝 Exploring **Vim** and keyboard-driven text editing.
- 🤝 Open to collaboration, knowledge sharing, and interesting development projects.

## 🎯 Current Focus

- Building and improving real-world software projects.
- Developing **DocuMind AI**, a local-first document assistant powered by AI.
- Improving software architecture, application security, testing, and maintainability.
- Expanding my knowledge of desktop development, web technologies, databases, and Linux.

## Other Interests

- Local-first AI and document-processing tools.
- Python automation and desktop development.
- Linux systems and developer tooling.
- Open-source collaboration.

## 🌐 Connect with Me

[Instagram](https://www.instagram.com/iramin_.1/) · [Telegram](https://t.me/RaminKhosravii85) · [WhatsApp](https://wa.me/989373811239)

### Developer Community — R-DEV HUB

A community for developers, programming enthusiasts, and tech learners to connect, exchange knowledge, discuss ideas, and grow together.

[Join R-DEV HUB on Telegram](https://t.me/devrhub)

<p align="center"><strong><em>「 Always learning. Always building. 」</em></strong><br><sub>不断学习 · 持续创造</sub></p>
`;
await writeFile(join(root,'README.md'),md);
console.log(`Rendered ${cards.length} SVGs. Data source: ${sample?'sample data':'live GitHub GraphQL data'}.`);
