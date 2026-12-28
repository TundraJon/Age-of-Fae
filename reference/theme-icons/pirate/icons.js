const OUT='#0f172a';
const outl=(extra='')=>`stroke="${OUT}" stroke-width="1.2" stroke-linejoin="round" ${extra}`;
// ---- Clan crests, 24x24, flat fill c with the dark outline ----
export const CRESTS={
 treasure:(c)=>`<g ${outl()} fill="${c}"><path d="M4 11.5 H20 V19 Q20 20.2 18.8 20.2 H5.2 Q4 20.2 4 19 Z"/><path d="M4 11.5 Q4 5 12 5 Q20 5 20 11.5 Z"/><path d="M4 11.5 H20" fill="none"/><path d="M9 5.4 V20.2 M15 5.4 V20.2" fill="none" stroke-width="1"/><rect x="10.3" y="10" width="3.4" height="4.6" rx="0.8" fill="${OUT}"/></g>`,
 ship:(c)=>`<g ${outl()} fill="${c}"><path d="M2.6 15.4 H21.4 L18.4 20.6 H5.6 Z"/><rect x="11.2" y="2.6" width="1.6" height="12.8" fill="${OUT}"/><path d="M13 3.8 Q20.6 7.6 19.4 13.4 H13 Z"/><path d="M11 5.6 Q5.4 8.6 4.6 13.4 H11 Z"/></g><path d="M12 2.6 L16 3.8 L12 5 Z" fill="#e5484d" stroke="${OUT}" stroke-width="0.8" stroke-linejoin="round"/>`,
 swords:(c)=>[45,-45].map(a=>`<g transform="rotate(${a} 12 12)" ${outl()} fill="${c}"><path d="M11 2.2 L12 1 L13 2.2 V15.2 H11 Z"/><rect x="7.6" y="15.2" width="8.8" height="2" rx="0.8"/><rect x="11" y="17.2" width="2" height="3.6"/><circle cx="12" cy="21.4" r="1.4"/></g>`).join(''),
 wheel:(c)=>`<g fill="none"><g stroke="${OUT}" stroke-width="3.6" stroke-linecap="round">${Array.from({length:8},(_,i)=>{const a=i*Math.PI/4;return `<line x1="${(12+3*Math.cos(a)).toFixed(1)}" y1="${(12+3*Math.sin(a)).toFixed(1)}" x2="${(12+10.2*Math.cos(a)).toFixed(1)}" y2="${(12+10.2*Math.sin(a)).toFixed(1)}"/>`}).join('')}<circle cx="12" cy="12" r="6.6"/></g><g stroke="${c}" stroke-width="1.7" stroke-linecap="round">${Array.from({length:8},(_,i)=>{const a=i*Math.PI/4;return `<line x1="${(12+3*Math.cos(a)).toFixed(1)}" y1="${(12+3*Math.sin(a)).toFixed(1)}" x2="${(12+10.2*Math.cos(a)).toFixed(1)}" y2="${(12+10.2*Math.sin(a)).toFixed(1)}"/>`}).join('')}<circle cx="12" cy="12" r="6.6"/></g></g><circle cx="12" cy="12" r="2.6" ${outl()} fill="${c}"/>`,
 bottle:(c)=>`<g ${outl()} fill="${c}"><rect x="10.1" y="1.6" width="3.8" height="2.6" rx="0.6" fill="#c08a4a"/><path d="M10.2 4.2 H13.8 V8 L16.2 11 V20.2 Q16.2 22 14.4 22 H9.6 Q7.8 22 7.8 20.2 V11 L10.2 8 Z"/><rect x="8.9" y="13" width="6.2" height="5" fill="#fff" fill-opacity="0.75" stroke-width="0.8"/></g>`,
 crown:(c)=>`<g ${outl()} fill="${c}"><path d="M3.2 17.6 L4.4 6.8 L9 11.8 L12 4.6 L15 11.8 L19.6 6.8 L20.8 17.6 Z"/><rect x="3" y="17.6" width="18" height="3.4" rx="0.8"/></g><circle cx="12" cy="13.4" r="1.3" fill="#e5484d" ${outl('stroke-width="0.8"')}/><circle cx="7.4" cy="14.4" r="1" fill="#4fc3d9" ${outl('stroke-width="0.8"')}/><circle cx="16.6" cy="14.4" r="1" fill="#4fc3d9" ${outl('stroke-width="0.8"')}/>`
};
export const COLORS={treasure:'#facc15',ship:'#f4f8fb',swords:'#e5484d',wheel:'#7b93c4',bottle:'#b072d1',crown:'#22a55b'};
// ---- Dice faces, 100x100 ----
export const DICE={
 M:`<defs><linearGradient id="pcHat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3f4d"/><stop offset="1" stop-color="#111520"/></linearGradient><linearGradient id="pcGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe27a"/><stop offset="1" stop-color="#d9a520"/></linearGradient></defs>
 <path d="M70 26 C86 14 98 28 90 46 C86 36 80 32 72 32 Z" fill="#e5484d" stroke="#8d1d22" stroke-width="2"/>
 <path d="M8 66 L26 34 Q50 14 74 34 L92 66 Q50 82 8 66 Z" fill="url(#pcHat)" stroke="#0a0d14" stroke-width="3" stroke-linejoin="round"/>
 <path d="M8 66 Q50 82 92 66" fill="none" stroke="url(#pcGold)" stroke-width="6" stroke-linecap="round"/>
 <path d="M26 34 Q50 14 74 34" fill="none" stroke="url(#pcGold)" stroke-width="4" stroke-linecap="round"/>
 <ellipse cx="50" cy="50" rx="11" ry="10" fill="#f4f1e8" stroke="#0a0d14" stroke-width="2"/><rect x="43.5" y="55" width="13" height="7" rx="2" fill="#f4f1e8" stroke="#0a0d14" stroke-width="2"/>
 <ellipse cx="45.5" cy="49" rx="3" ry="3.6" fill="#0a0d14"/><ellipse cx="54.5" cy="49" rx="3" ry="3.6" fill="#0a0d14"/><path d="M47.5 59 V62 M50 59 V62 M52.5 59 V62" stroke="#0a0d14" stroke-width="1.4"/>
 <path d="M22 76 L78 86 M78 76 L22 86" stroke="#f4f1e8" stroke-width="6" stroke-linecap="round"/><path d="M22 76 L78 86 M78 76 L22 86" stroke="#0a0d14" stroke-width="1.2" stroke-linecap="round" opacity=".5"/>`,
 B:`<defs><linearGradient id="pcBar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a93a6"/><stop offset=".45" stop-color="#4a5163"/><stop offset="1" stop-color="#1e222d"/></linearGradient></defs>
 <circle cx="38" cy="74" r="15" fill="#8a5a2e" stroke="#4a2f14" stroke-width="3"/><circle cx="38" cy="74" r="4" fill="#4a2f14"/><path d="M38 59 V89 M23 74 H53 M27.4 63.4 L48.6 84.6 M48.6 63.4 L27.4 84.6" stroke="#4a2f14" stroke-width="2.4"/>
 <path d="M16 70 L78 70" stroke="#4a2f14" stroke-width="7" stroke-linecap="round"/>
 <g transform="rotate(-18 50 56)"><rect x="12" y="42" width="66" height="24" rx="9" fill="url(#pcBar)" stroke="#0e1118" stroke-width="3"/><rect x="68" y="38" width="12" height="32" rx="4" fill="#5b6378" stroke="#0e1118" stroke-width="3"/><circle cx="11" cy="54" r="6" fill="#4a5163" stroke="#0e1118" stroke-width="3"/><path d="M26 46 H62" stroke="#c9d0de" stroke-width="3" stroke-linecap="round" opacity=".55"/></g>
 <circle cx="86" cy="26" r="9" fill="#2a2f3b" stroke="#0e1118" stroke-width="3"/><circle cx="83" cy="23" r="2.6" fill="#8a93a6"/>`,
 D:`<path d="M51 14 C76 0 96 18 82 40" fill="none" stroke="#7a5230" stroke-width="7" stroke-linecap="round"/><path d="M51 14 C76 0 96 18 82 40" fill="none" stroke="#c89a63" stroke-width="3.4" stroke-linecap="round" stroke-dasharray="6 3"/>
 <g fill="none" stroke-linecap="round"><g stroke="#1b202b" stroke-width="12"><path d="M51 22 V70"/><path d="M51 74 C28 74 20 56 22 40"/><path d="M51 74 C74 74 82 56 80 40"/><path d="M51 74 C42 74 38 82 40 90"/></g><g stroke="#b9c3d6" stroke-width="6.4"><path d="M51 22 V70"/><path d="M51 74 C28 74 20 56 22 40"/><path d="M51 74 C74 74 82 56 80 40"/><path d="M51 74 C42 74 38 82 40 90"/></g></g>
 <circle cx="51" cy="16" r="8.5" fill="none" stroke="#1b202b" stroke-width="9"/><circle cx="51" cy="16" r="8.5" fill="none" stroke="#b9c3d6" stroke-width="4.4"/>
 <path d="M22 40 l-5 -9 l11 3 Z M80 40 l5 -9 l-11 3 Z" fill="#b9c3d6" stroke="#1b202b" stroke-width="2.4" stroke-linejoin="round"/>`
};
const HAND={1:{skin:'#e0aa80',band:'#e5484d',shirt:'#e5484d'},2:{skin:'#b97a50',band:'#2f6fda',shirt:'#2f6fda'},3:{skin:'#f3c79e',band:'#2fa862',shirt:'#2fa862'}};
export const HANDS=(n)=>{const h=HAND[n];return `
 <path d="M18 96 Q18 70 50 70 Q82 70 82 96 Z" fill="#f4f1e8" stroke="#1b202b" stroke-width="3"/>
 <path d="M22 88 H78 M20 80 H80" stroke="${h.shirt}" stroke-width="5"/>
 <circle cx="50" cy="46" r="23" fill="${h.skin}" stroke="#1b202b" stroke-width="3"/>
 <path d="M27 42 Q50 12 73 42 Q50 34 27 42 Z" fill="${h.band}" stroke="#1b202b" stroke-width="3" stroke-linejoin="round"/>
 <path d="M72 38 L90 30 L86 46 Z" fill="${h.band}" stroke="#1b202b" stroke-width="3" stroke-linejoin="round"/>
 <circle cx="41" cy="50" r="3.2" fill="#1b202b"/><circle cx="59" cy="50" r="3.2" fill="#1b202b"/>
 <path d="M40 60 Q50 67 60 60" fill="none" stroke="#1b202b" stroke-width="3" stroke-linecap="round"/>
 <circle cx="73" cy="55" r="3" fill="#ffd84a" stroke="#1b202b" stroke-width="1.5"/>`};
