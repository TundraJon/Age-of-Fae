const OUT='#0f172a';
const o=(x='')=>`stroke="${OUT}" stroke-width="1.2" stroke-linejoin="round" ${x}`;
export const CRESTS={
 sunlit:(c)=>`<rect x="7.4" y="2.6" width="9.2" height="18.8" rx="3.4" fill="${c}" ${o()}/><path d="M7.4 8 H16.6 M7.4 12 H16.6 M7.4 16 H16.6" fill="none" ${o('stroke-width="1"')}/><path d="M7.4 7 L3 11 V17 L7.4 15 M16.6 7 L21 11 V17 L16.6 15" fill="${c}" ${o()}/>`,
 frost:(c)=>`<path d="M9 2.6 H15 V9 L20.4 19.6 Q20.8 21.4 19 21.4 H5 Q3.2 21.4 3.6 19.6 L9 9 Z" fill="${c}" ${o()}/><path d="M6.4 15.4 H17.6" fill="none" ${o('stroke-width="1"')}/><circle cx="10.4" cy="18" r="1" fill="${OUT}" fill-opacity=".6"/><circle cx="14" cy="17.6" r="1.3" fill="${OUT}" fill-opacity=".6"/>`,
 thistle:(c)=>`<path d="M8.4 3 H15.6 L19.4 17 H4.6 Z" fill="${c}" fill-opacity=".45" ${o('stroke-width="1"')}/><ellipse cx="12" cy="18.2" rx="8.6" ry="3.2" fill="${c}" ${o()}/><circle cx="9.4" cy="12.4" r="1.2" fill="${c}" ${o('stroke-width="1"')}/><circle cx="14.6" cy="9.4" r="1.2" fill="${c}" ${o('stroke-width="1"')}/><circle cx="12.2" cy="6.2" r="1" fill="${c}" ${o('stroke-width="1"')}/>`,
 starlight:(c)=>`<path d="M9.2 2.6 H14.8 V9.2 H21.4 V14.8 H14.8 V21.4 H9.2 V14.8 H2.6 V9.2 H9.2 Z" fill="${c}" ${o('stroke-width="1.4"')}/>`,
 shadowbriar:(c)=>`<path d="M12 2 L20.4 5 V12 Q20.4 18.6 12 22 Q3.6 18.6 3.6 12 V5 Z" fill="${c}" ${o('stroke-width="1.3"')}/><path d="M12 6.4 L13.6 10.4 L17.8 10.6 L14.5 13.2 L15.6 17.2 L12 14.9 L8.4 17.2 L9.5 13.2 L6.2 10.6 L10.4 10.4 Z" fill="${OUT}" fill-opacity=".7"/>`,
 throne:(c)=>`<g ${o()} fill="${c}"><rect x="8" y="2.6" width="8" height="10" rx="2.4"/><rect x="5.4" y="9" width="3" height="7.4" rx="1"/><rect x="15.6" y="9" width="3" height="7.4" rx="1"/><rect x="7" y="12" width="10" height="4.6" rx="1.4"/><rect x="10.6" y="16.6" width="2.8" height="3"/><ellipse cx="12" cy="20.4" rx="6" ry="1.6"/></g>`
};
export const COLORS={sunlit:'#fb923c',frost:'#4f95e8',thistle:'#facc15',starlight:'#22c58b',shadowbriar:'#e5484d',throne:'#f4f8fb'};
const SK={1:'#e0aa80',2:'#b97a50',3:'#f3c79e'}, HR={1:'#3b2a1e',2:'#111118',3:'#d9a520'};
const bust=(shirt,sk,hr,extra='')=>`
 <path d="M12 98 Q12 70 50 70 Q88 70 88 98 Z" fill="${shirt}" stroke="#14161f" stroke-width="3"/>
 <path d="M30 72 Q50 86 70 72 L70 69 Q50 81 30 69 Z" fill="#1b1b22"/>
 <circle cx="50" cy="48" r="21" fill="${sk}" stroke="#14161f" stroke-width="3"/>
 <path d="M28 46 Q28 20 50 20 Q72 20 72 46 Q60 34 50 36 Q40 34 28 46 Z" fill="${hr}" stroke="#14161f" stroke-width="3" stroke-linejoin="round"/>
 <circle cx="42" cy="50" r="3" fill="#14161f"/><circle cx="58" cy="50" r="3" fill="#14161f"/><path d="M42 61 Q50 67 58 61" fill="none" stroke="#14161f" stroke-width="3" stroke-linecap="round"/>${extra}`;
export const HANDS=(n)=>bust('#d4373a',SK[n],HR[n],`<circle cx="68" cy="88" r="5.4" fill="#ffd84a" stroke="#14161f" stroke-width="2"/>`);
export const DICE={
 M:bust('#e8b923','#e0aa80','#8a8a96',`<path d="M38 80 H44 M38 85 H44 M38 90 H44" stroke="#14161f" stroke-width="3" stroke-linecap="round"/><circle cx="68" cy="88" r="5.4" fill="#14161f" stroke="#ffd84a" stroke-width="2"/>`),
 B:`<g transform="rotate(35 50 50)"><rect x="44" y="6" width="12" height="62" rx="5" fill="#b9c3d6" stroke="#1b202b" stroke-width="3"/><path d="M36 6 Q36 -2 44 0 L50 12 L56 0 Q64 -2 64 6 Q64 20 50 24 Q36 20 36 6 Z" fill="#b9c3d6" stroke="#1b202b" stroke-width="3" stroke-linejoin="round"/></g>
 <g stroke-linejoin="round"><circle cx="38" cy="66" r="20" fill="#fb923c" stroke="#1b202b" stroke-width="3"/>${Array.from({length:8},(_,i)=>`<rect x="34" y="40" width="8" height="9" rx="2" fill="#fb923c" stroke="#1b202b" stroke-width="3" transform="rotate(${i*45} 38 66)"/>`).join('')}<circle cx="38" cy="66" r="19" fill="#fb923c"/><circle cx="38" cy="66" r="7.5" fill="#1b202b"/></g>`,
 D:`<defs><radialGradient id="shNuc" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#e6f6ff"/><stop offset="1" stop-color="#4f95e8"/></radialGradient></defs>
 <g fill="none" stroke="#1b202b" stroke-width="9"><ellipse cx="50" cy="50" rx="40" ry="14"/><ellipse cx="50" cy="50" rx="40" ry="14" transform="rotate(60 50 50)"/><ellipse cx="50" cy="50" rx="40" ry="14" transform="rotate(-60 50 50)"/></g>
 <g fill="none" stroke="#4f95e8" stroke-width="4.4"><ellipse cx="50" cy="50" rx="40" ry="14"/><ellipse cx="50" cy="50" rx="40" ry="14" transform="rotate(60 50 50)"/><ellipse cx="50" cy="50" rx="40" ry="14" transform="rotate(-60 50 50)"/></g>
 <circle cx="50" cy="50" r="10" fill="url(#shNuc)" stroke="#1b202b" stroke-width="3"/>`
};
