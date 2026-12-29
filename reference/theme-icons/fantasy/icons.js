const OUT='#0f172a';
const o=(x='')=>`stroke="${OUT}" stroke-width="1.2" stroke-linejoin="round" ${x}`;
export const CRESTS={
 sunlit:(c)=>{const rays=Array.from({length:8},(_,i)=>{const a=i*Math.PI/4,w=.33;const pt=(r,d)=>`${(12+r*Math.cos(a+d)).toFixed(1)},${(12+r*Math.sin(a+d)).toFixed(1)}`;return `<polygon points="${pt(7.4,-w)} ${pt(11.6,0)} ${pt(7.4,w)}"/>`}).join('');return `<g fill="${c}" ${o()}>${rays}<circle cx="12" cy="12" r="5.6"/></g><circle cx="12" cy="12" r="2.2" fill="${OUT}" fill-opacity=".5"/>`},
 frost:(c)=>`<path d="M4.4 12 Q4.4 3.4 12 3.4 Q19.6 3.4 19.6 12 Q19.6 15 17.4 16.6 V19.6 H6.6 V16.6 Q4.4 15 4.4 12 Z" fill="${c}" ${o()}/><circle cx="8.8" cy="11.4" r="2.2" fill="${OUT}"/><circle cx="15.2" cy="11.4" r="2.2" fill="${OUT}"/><path d="M12 13.4 L10.8 15.4 H13.2 Z" fill="${OUT}"/><path d="M9.6 17 V19.6 M12 17 V19.6 M14.4 17 V19.6" fill="none" ${o('stroke-width="1"')}/>`,
 thistle:(c)=>`<path d="M1.8 20.6 L8.6 7.4 L12.2 13.4 L15.4 9 L22.2 20.6 Z" fill="${c}" ${o()}/><path d="M6.4 11.6 L8.6 7.4 L10.8 11.2 L9 10.6 L7.8 12 Z" fill="#fff" ${o('stroke-width="1"')}/>`,
 starlight:(c)=>`<g ${o()} fill="${c}"><path d="M12 2.2 L18.2 10.6 H14.6 L19.6 17 H4.4 L9.4 10.6 H5.8 Z"/><rect x="10.4" y="17" width="3.2" height="4.4"/></g>`,
 shadowbriar:(c)=>`<g ${o()} fill="${c}"><path d="M5.6 21 V9 H4 V4.4 H7.4 V6.6 H9.4 V4.4 H14.6 V6.6 H16.6 V4.4 H20 V9 H18.4 V21 Z"/></g><path d="M12 21 V16.6 Q12 14.2 14 14.2 Q16 14.2 16 16.6 V21" fill="${OUT}" transform="translate(-2 0)"/><rect x="10.4" y="9.6" width="3.2" height="3.6" rx="1.6" fill="${OUT}"/>`,
 throne:(c)=>`<path d="M3.4 18.2 L3 7 L8.2 11.6 L12 4 L15.8 11.6 L21 7 L20.6 18.2 Z" fill="${c}" ${o('stroke-width="1.4"')}/><rect x="3" y="18.2" width="18" height="3.2" rx=".8" fill="${c}" ${o('stroke-width="1.4"')}/><circle cx="12" cy="3.4" r="1.5" fill="${c}" ${o('stroke-width="1"')}/><circle cx="3" cy="6.4" r="1.3" fill="${c}" ${o('stroke-width="1"')}/><circle cx="21" cy="6.4" r="1.3" fill="${c}" ${o('stroke-width="1"')}/>`
};
export const COLORS={sunlit:'#facc15',frost:'#f4f8fb',thistle:'#fb923c',starlight:'#22a55b',shadowbriar:'#7b93c4',throne:'#e5484d'};
const TAB={1:'#e5484d',2:'#2f6fda',3:'#2fa862'};
export const HANDS=(n)=>`
 <path d="M12 98 Q12 70 50 70 Q88 70 88 98 Z" fill="#9aa4b4" stroke="#1b202b" stroke-width="3"/>
 <path d="M28 98 Q28 78 50 78 Q72 78 72 98 Z" fill="${TAB[n]}" stroke="#1b202b" stroke-width="3"/>
 <circle cx="50" cy="52" r="20" fill="#e6b98f" stroke="#1b202b" stroke-width="3"/>
 <path d="M26 50 Q26 14 50 14 Q74 14 74 50 Z" fill="#aab4c4" stroke="#1b202b" stroke-width="3" stroke-linejoin="round"/>
 <path d="M18 50 H82" stroke="#1b202b" stroke-width="3" stroke-linecap="round"/><path d="M18 50 H82" stroke="#aab4c4" stroke-width="1.4" stroke-linecap="round"/>
 <rect x="46" y="40" width="8" height="22" rx="3" fill="#aab4c4" stroke="#1b202b" stroke-width="3"/>
 <circle cx="40" cy="58" r="2.8" fill="#1b202b"/><circle cx="60" cy="58" r="2.8" fill="#1b202b"/>
 <path d="M42 70 Q50 74 58 70" fill="none" stroke="#1b202b" stroke-width="2.6" stroke-linecap="round"/>`;
export const DICE={
 M:`<defs><linearGradient id="ftGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe27a"/><stop offset="1" stop-color="#d9a520"/></linearGradient></defs>
 <path d="M24 56 Q2 52 6 12 Q18 30 28 36 Z" fill="#f1ead6" stroke="#2a2418" stroke-width="3" stroke-linejoin="round"/><path d="M76 56 Q98 52 94 12 Q82 30 72 36 Z" fill="#f1ead6" stroke="#2a2418" stroke-width="3" stroke-linejoin="round"/>
 <path d="M22 66 Q20 20 50 18 Q80 20 78 66 L72 80 H28 Z" fill="#7a8398" stroke="#1b202b" stroke-width="3" stroke-linejoin="round"/>
 <rect x="22" y="38" width="56" height="9" rx="2" fill="url(#ftGold)" stroke="#1b202b" stroke-width="3"/>
 <path d="M30 52 H70 V60 Q70 66 62 66 H38 Q30 66 30 60 Z" fill="#12151d" stroke="#1b202b" stroke-width="3" stroke-linejoin="round"/><path d="M36 58 H48 M52 58 H64" stroke="#ffb03a" stroke-width="3" stroke-linecap="round"/>
 <rect x="46" y="30" width="8" height="40" rx="2" fill="#9aa4b4" stroke="#1b202b" stroke-width="3"/>`,
 B:`<path d="M22 10 Q0 50 22 90" fill="none" stroke="#2a1a0c" stroke-width="12" stroke-linecap="round"/><path d="M22 10 Q0 50 22 90" fill="none" stroke="#9a6a3a" stroke-width="6" stroke-linecap="round"/><path d="M22 10 L22 90" stroke="#e8e2d0" stroke-width="2.4" opacity=".8"/>
 <path d="M16 50 H84" stroke="#2a1a0c" stroke-width="8" stroke-linecap="round"/><path d="M16 50 H84" stroke="#c9b28a" stroke-width="3.6" stroke-linecap="round"/><path d="M84 40 L98 50 L84 60 Z" fill="#cfd6e4" stroke="#1b202b" stroke-width="3" stroke-linejoin="round"/>
 <path d="M18 50 L8 40 M24 50 L14 40 M18 50 L8 60 M24 50 L14 60" stroke="#e5484d" stroke-width="3.4" stroke-linecap="round"/>`,
 D:`<path d="M44 52 Q20 30 4 40 Q16 44 12 58 Q22 52 22 66 Q32 56 40 68 Z" fill="#3aa9d9" stroke="#13222b" stroke-width="3" stroke-linejoin="round"/><path d="M12 58 L40 56 M22 66 L40 60" stroke="#13222b" stroke-width="2" opacity=".6"/>
 <path d="M42 90 V66 Q42 44 56 40 Q74 38 78 52 L96 62 L80 68 Q70 66 66 74 V90 Z" fill="#d9a520" stroke="#13222b" stroke-width="3" stroke-linejoin="round"/>
 <path d="M78 52 L98 62 L80 68 Z" fill="#fb923c" stroke="#13222b" stroke-width="3" stroke-linejoin="round"/>
 <path d="M52 42 L48 26 L60 38 L66 22 L68 40" fill="#e8892f" stroke="#13222b" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
 <circle cx="64" cy="53" r="4" fill="#fff" stroke="#13222b" stroke-width="2"/><circle cx="65" cy="53.4" r="1.8" fill="#13222b"/>`
};
