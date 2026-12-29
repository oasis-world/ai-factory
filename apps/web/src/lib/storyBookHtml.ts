export interface BookVersionEmbed {
  id: string
  label: string
  metaHtml: string
  linesHtml: string[]
  dataUrl: string
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const total = Math.floor(seconds)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

export function splitNarration(text: string): string[] {
  return text.split(/\n\s*\n|[。！？!?]\s*/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .map((part) => /[。！？!?.…]$/.test(part) ? part : `${part}。`)
}

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char] ?? char)
}

export function embedVersionLines(text: string): string[] {
  return splitNarration(text).map((line) => `<p>${escapeHtml(line)}</p>`)
}

/** One self-contained HTML storybook: blurred ambience, voice-synced text, language tracks. */
export function buildStoryBookHtml(
  data: { title: string; narration: string; voiceLabel: string },
  audioDataUrl: string,
  coverDataUrl = '',
  versions: BookVersionEmbed[] = [],
  coverDesktopDataUrl = '',
): string {
  const title = escapeHtml(data.title || '未命名故事')
  const voice = escapeHtml(data.voiceLabel)
  const tracks: BookVersionEmbed[] = versions.length ? versions : [{
    id: 'default', label: '默认', metaHtml: `朗读 · ${voice}`,
    linesHtml: embedVersionLines(data.narration), dataUrl: audioDataUrl,
  }]
  // Store each asset once in CSS variables / JS payload; base64 is ~33% larger
  // than the binary, so duplicating it (audio src + payload, cover bg + thumb)
  // would roughly double the exported file size.
  const cover = coverDataUrl.replace(/'/g, '%27')
  const coverDesktop = coverDesktopDataUrl.replace(/'/g, '%27')
  const coverVars = [
    cover ? `--cover:url('${cover}')` : '',
    coverDesktop ? `--cover-d:url('${coverDesktop}')` : '',
  ].filter(Boolean).join(';')
  const coverVarRule = coverVars ? `:root{${coverVars}}` : ''
  const desktopCoverRule = coverDesktop
    ? `@media(min-width:760px){.bg.cover{background-image:var(--cover-d)}}` : ''
  const coverThumb = cover ? '<div class="thumb" aria-label="封面"></div>' : ''
  const multi = tracks.length > 1
  const langs = multi
    ? `<div class="langs" id="langs">${tracks.map((v, i) =>
      `<button class="lang${i === 0 ? ' is-active' : ''}" data-i="${i}" type="button">${escapeHtml(v.label)}</button>`).join('')}</div>`
    : ''
  const payload = JSON.stringify(tracks.map((v) => ({
    metaHtml: v.metaHtml,
    linesHtml: v.linesHtml,
    dataUrl: v.dataUrl.replace(/'/g, '%27'),
  }))).replace(/</g, '\\u003c')
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · 有声故事书</title>
<style>
${coverVarRule}
*{box-sizing:border-box}
html,body{height:100%;margin:0}
body{font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;color:#f6f4ed;background:#112320;overflow:hidden}
.bg{position:fixed;inset:-28%;filter:blur(78px) saturate(1.15);opacity:.9;animation:drift 26s ease-in-out infinite alternate;
background:radial-gradient(circle at 20% 24%,#3f8e7c 0%,transparent 44%),radial-gradient(circle at 78% 20%,#c8a466 0%,transparent 42%),radial-gradient(circle at 62% 82%,#2a6070 0%,transparent 46%),radial-gradient(circle at 18% 78%,#8b6d62 0%,transparent 42%),#112320}
.bg.cover{background-image:var(--cover);background-size:cover;background-position:center;filter:blur(62px) saturate(1.25) brightness(.68)}
@keyframes drift{from{transform:scale(1) translate3d(0,0,0)}to{transform:scale(1.12) translate3d(-2%,1.5%,0)}}
.veil{position:fixed;inset:0;background:radial-gradient(ellipse at 50% 42%,transparent 28%,rgba(8,18,16,.68) 100%)}
.book{position:relative;z-index:1;height:100dvh;max-width:820px;margin:0 auto;padding:28px 22px 24px;display:flex;flex-direction:column;gap:12px}
.head{text-align:center;flex:none}
.thumb{width:62px;height:62px;background-image:var(--cover);background-size:cover;background-position:center;border-radius:14px;border:1px solid rgba(255,255,255,.24);box-shadow:0 8px 22px rgba(0,0,0,.3);margin-bottom:8px}
.kicker{display:inline-block;padding:5px 13px;border-radius:999px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.16);color:#b5e2d2;font-size:10.5px;font-weight:700;letter-spacing:.16em;backdrop-filter:blur(8px)}
.langs{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin-top:10px}
.lang{padding:5px 11px;border-radius:999px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.07);color:rgba(246,244,237,.72);font-size:11.5px;cursor:pointer}
.lang.is-active{background:#4b9a8a;border-color:#68c7b0;color:#fff;font-weight:700}
h1{margin:10px 0 4px;font-family:"Songti SC","Noto Serif SC",Georgia,serif;font-size:clamp(19px,3.4vw,27px);line-height:1.4;font-weight:600;letter-spacing:.02em}
.meta{margin:0;color:rgba(246,244,237,.62);font-size:11.5px;letter-spacing:.04em}
.window{position:relative;flex:1;min-height:0;overflow:hidden;-webkit-mask-image:linear-gradient(to bottom,transparent,#000 18%,#000 80%,transparent);mask-image:linear-gradient(to bottom,transparent,#000 18%,#000 80%,transparent)}
.track{position:absolute;left:0;right:0;top:0;will-change:transform}
.track p{margin:0 auto 24px;max-width:640px;font-family:"Songti SC","Noto Serif SC",Georgia,serif;font-size:clamp(16px,2.2vw,20px);line-height:2;letter-spacing:.06em;color:rgba(246,244,237,.34);text-align:center;transition:color .55s ease,opacity .55s ease,text-shadow .55s ease}
.track p.is-active{color:#fffdf7;text-shadow:0 2px 26px rgba(255,244,214,.28)}
.ctrl{flex:none;display:flex;align-items:center;gap:13px;padding:13px 16px;border-radius:20px;background:rgba(16,32,29,.52);border:1px solid rgba(255,255,255,.14);backdrop-filter:blur(16px);box-shadow:0 14px 34px rgba(0,0,0,.2)}
.play{width:48px;height:48px;flex:none;border:0;border-radius:50%;background:linear-gradient(145deg,#4b9a8a,#68b7a4);color:#fff;display:grid;place-items:center;cursor:pointer;box-shadow:0 6px 18px rgba(75,154,138,.35)}
.play svg{width:21px;height:21px;fill:currentColor}
.mid{flex:1;min-width:0;display:flex;flex-direction:column;gap:6px}
.row{display:flex;justify-content:space-between;font-size:11px;color:rgba(246,244,237,.66)}
input[type=range]{width:100%;height:5px;appearance:none;background:rgba(255,255,255,.22);border-radius:999px;outline:none;cursor:pointer}
#seek::-webkit-slider-thumb{appearance:none;width:14px;height:14px;border-radius:50%;background:#8cd8c4;box-shadow:0 0 0 3px rgba(140,216,196,.22)}
#speed{background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.16);border-radius:10px;color:#fff;padding:7px 9px;font-size:11.5px;cursor:pointer}
#speed option{color:#1c322d}
.vol{display:flex;align-items:center;gap:8px;padding:0 8px}
.vol input[type=range]{background:rgba(255,255,255,.18)}
#err{margin:0;padding:9px 13px;border-radius:11px;background:rgba(163,62,55,.24);border:1px solid rgba(240,160,150,.4);color:#ffd9d5;font-size:11.5px;line-height:1.6}
#err[hidden]{display:none}
#audio{display:none;width:100%}
.foot{text-align:center;color:rgba(246,244,237,.4);font-size:10.5px;flex:none}
@media(max-width:520px){.book{padding:18px 14px 16px}.track p{margin-bottom:18px}.ctrl{gap:9px;padding:11px 12px}.play{width:42px;height:42px}}
@media(prefers-reduced-motion:reduce){.bg{animation:none}}
${desktopCoverRule}
</style></head><body>
<div class="bg${cover ? ' cover' : ''}" aria-hidden="true"></div><div class="veil" aria-hidden="true"></div>
<main class="book">
<header class="head">${coverThumb}<span class="kicker">✦ 有声故事书</span>${langs}<h1>${title}</h1><p class="meta" id="meta">朗读 · ${voice}</p></header>
<div class="window" id="window"><div class="track" id="track"></div></div>
<p id="err" role="alert" hidden></p>
<audio id="audio" preload="metadata"></audio>
<div class="ctrl">
<button class="play" id="play" type="button" aria-label="播放"><svg id="icon" viewBox="0 0 24 24"><path d="M8 5l11 7-11 7V5z"/></svg></button>
<div class="mid"><div class="row"><span>边听边读</span><span id="time">0:00 / 0:00</span></div><input id="seek" type="range" min="0" max="1000" value="0" aria-label="播放进度"></div>
<select id="speed" aria-label="播放速度"><option value="0.75">0.75×</option><option value="1" selected>1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option></select>
</div>
<div class="vol"><input id="volume" type="range" min="0" max="1" step="0.05" value="1" aria-label="音量"></div>
<p class="foot">由 AI Factory 生成 · 单文件离线可播放</p>
</main>
<script>
(function(){
var versions=${payload};
var a=document.getElementById('audio'),b=document.getElementById('play'),i=document.getElementById('icon'),s=document.getElementById('seek'),t=document.getElementById('time'),r=document.getElementById('speed'),v=document.getElementById('volume'),w=document.getElementById('window'),k=document.getElementById('track'),e=document.getElementById('err'),m=document.getElementById('meta'),langs=document.getElementById('langs'),p=Array.prototype.slice.call(k.querySelectorAll('p'));
var fmt=function(x){if(!isFinite(x)||x<0)return '0:00';var n=Math.floor(x);return Math.floor(n/60)+':'+('0'+(n%60)).slice(-2)};
var weights=[],total=0;
function measure(){weights=p.map(function(el){return Math.max(1,el.textContent.length)});total=weights.reduce(function(x,y){return x+y},0)}
function fail(msg){e.textContent='音频播放失败：'+msg+'。已显示浏览器原生播放器。';e.hidden=false;a.controls=true;a.style.display='block'}
function sync(){
var d=a.duration||0,tm=fmt(a.currentTime)+' / '+fmt(d);if(t.textContent!==tm)t.textContent=tm;
if(d>0)s.value=Math.round(a.currentTime/d*1000);
if(!d||!total||!p.length)return;
var ratio=Math.min(1,Math.max(0,a.currentTime/d)),pos=ratio*total,acc=0,idx=0,frac=0;
for(var j=0;j<weights.length;j++){if(pos<acc+weights[j]||j===weights.length-1){idx=j;frac=Math.min(1,Math.max(0,(pos-acc)/weights[j]));break}acc+=weights[j]}
var el=p[idx],anchor=w.clientHeight*(0.74-0.34*ratio),off=el.offsetTop+frac*el.offsetHeight-anchor;
k.style.transform='translate3d(0,'+(-Math.round(off))+'px,0)';
for(var q=0;q<p.length;q++)p[q].classList.toggle('is-active',q===idx);
}
var raf=0;function loop(){sync();raf=requestAnimationFrame(loop)}
function startLoop(){if(!raf)raf=requestAnimationFrame(loop)}
function stopLoop(){if(raf){cancelAnimationFrame(raf);raf=0}}
function choose(idx){var v0=versions[idx];if(!v0)return;a.src=v0.dataUrl;k.innerHTML=v0.linesHtml.join('');m.innerHTML=v0.metaHtml;p=Array.prototype.slice.call(k.querySelectorAll('p'));measure();if(langs){var bs=langs.querySelectorAll('.lang');for(var q=0;q<bs.length;q++)bs[q].classList.toggle('is-active',q===idx)}sync()}
if(langs)langs.addEventListener('click',function(ev){var btn=ev.target.closest('.lang');if(btn)choose(Number(btn.dataset.i)||0)});
choose(0);
b.onclick=function(){if(a.paused){a.play().catch(function(err){fail(err&&err.message||'浏览器无法解码此音频')})}else a.pause()};
a.addEventListener('play',function(){e.hidden=true;startLoop();i.innerHTML='<path d="M6 5h4v14H6zm8 0h4v14h-4z"/>'});
a.addEventListener('pause',function(){stopLoop();sync();i.innerHTML='<path d="M8 5l11 7-11 7V5z"/>'});
a.addEventListener('ended',function(){stopLoop();sync()});
a.addEventListener('error',function(){fail('音频数据无法读取或解码')});
a.addEventListener('loadedmetadata',sync);a.addEventListener('timeupdate',sync);a.addEventListener('resize',sync);
window.addEventListener('resize',sync);
s.addEventListener('input',function(){if(a.duration>0){a.currentTime=Number(s.value)/1000*a.duration;sync()}});
r.addEventListener('change',function(){a.playbackRate=Number(r.value)});
v.addEventListener('input',function(){a.volume=Number(v.value)});
document.addEventListener('keydown',function(ev){if(ev.code==='Space'&&ev.target.tagName!=='SELECT'&&ev.target.tagName!=='INPUT'&&ev.target.tagName!=='BUTTON'){ev.preventDefault();b.click()}});
sync();
})();
</script></body></html>`
}
