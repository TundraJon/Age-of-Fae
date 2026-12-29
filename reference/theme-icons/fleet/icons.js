const OUT='#0f172a';
const o=(x='')=>`stroke="${OUT}" stroke-width="1.2" stroke-linejoin="round" ${x}`;
export const CRESTS={
 sunlit:(c)=>`<circle cx="12" cy="12" r="9.2" fill="${c}" ${o()}/><ellipse cx="12" cy="12" rx="4.2" ry="9.2" fill="none" ${o('stroke-width="1"')}/><path d="M3 12H21 M4.4 7.6H19.6 M4.4 16.4H19.6" fill="none" ${o('stroke-width="1"')}/>`,
 frost:(c)=>`<g fill="none" transform="rotate(-22 12 12)"><ellipse cx="12" cy="12" rx="10.6" ry="3.4" stroke="${OUT}" stroke-width="3.6"/><ellipse cx="12" cy="12" rx="10.6" ry="3.4" stroke="${c}" stroke-width="1.6"/></g><circle cx="12" cy="12" r="5.8" fill="${c}" ${o()}/><g fill="none" transform="rotate(-22 12 12)"><path d="M1.4 12 A10.6 3.4 0 0 0 22.6 12" stroke="${OUT}" stroke-width="3.6"/><path d="M1.4 12 A10.6 3.4 0 0 0 22.6 12" stroke="${c}" stroke-width="1.6"/></g>`,
 thistle:(c)=>`<circle cx="12" cy="12" r="9.2" fill="${c}" ${o()}/><path d="M3.6 8.6H20.4 M3.2 12.2H20.8 M4 15.8H20" fill="none" ${o('stroke-width="1.3"')}/><ellipse cx="15.4" cy="14" rx="2.3" ry="1.5" fill="${OUT}" fill-opacity=".55"/>`,
 starlight:(c)=>`<circle cx="12" cy="12" r="9.2" fill="${c}" ${o()}/><circle cx="8.6" cy="9" r="2.1" fill="none" ${o('stroke-width="1"')}/><circle cx="15.4" cy="13.4" r="2.8" fill="none" ${o('stroke-width="1"')}/><circle cx="9.6" cy="16.4" r="1.4" fill="none" ${o('stroke-width="1"')}/><path d="M12 2.8 Q10 4.4 8.4 3.4 M12 2.8 Q14 4.4 15.6 3.4" fill="none" ${o('stroke-width="1"')}/>`,
 shadowbriar:(c)=>`<path d="M4.6 9.4 L8.6 3.8 L15 4.8 L20.2 10 L18.6 17.4 L12.2 20.6 L6 17.6 Z" fill="${c}" ${o()}/><path d="M8.6 3.8 L10.6 11 L6 17.6 M10.6 11 L18.6 17.4 M10.6 11 L20.2 10" fill="none" ${o('stroke-width="1"')}/><circle cx="14.6" cy="8.4" r="1.4" fill="none" ${o('stroke-width="1"')}/>`,
 throne:(c)=>`<path d="M12 1.6l3.1 7.3 7.3 3.1-7.3 3.1-3.1 7.3-3.1-7.3-7.3-3.1 7.3-3.1z" fill="${c}" ${o('stroke-width="1.4"')}/><circle cx="12" cy="12" r="2.4" fill="${OUT}" fill-opacity=".55"/>`
};
export const COLORS={sunlit:'#4f95e8',frost:'#f4f8fb',thistle:'#b072d1',starlight:'#e5484d',shadowbriar:'#fb923c',throne:'#facc15'};
const ARM={1:'#4f95e8',2:'#e8892f',3:'#4fc27a'};
export const HANDS=(n)=>`
 <path d="M12 98 Q12 70 50 70 Q88 70 88 98 Z" fill="${ARM[n]}" stroke="#101626" stroke-width="3"/>
 <rect x="42" y="78" width="16" height="20" rx="3" fill="#101626" fill-opacity=".35"/>
 <path d="M24 54 Q24 14 50 14 Q76 14 76 54 L76 62 Q76 72 66 72 H34 Q24 72 24 62 Z" fill="#d6dce8" stroke="#101626" stroke-width="3" stroke-linejoin="round"/>
 <rect x="30" y="34" width="40" height="20" rx="10" fill="#0e1b2e" stroke="#101626" stroke-width="3"/>
 <path d="M36 41 H58" stroke="#7fe3ff" stroke-width="4" stroke-linecap="round"/>
 <path d="M50 14 V24" stroke="#101626" stroke-width="3"/><path d="M80 30 V10" stroke="#101626" stroke-width="3" stroke-linecap="round"/><circle cx="80" cy="9" r="3" fill="${ARM[n]}" stroke="#101626" stroke-width="2"/>`;
export const DICE={
 M:`<defs><linearGradient id="flGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe27a"/><stop offset="1" stop-color="#d9a520"/></linearGradient></defs>
 <path d="M16 60 Q16 22 50 22 Q84 22 84 60 Z" fill="#1c2f66" stroke="#0a1230" stroke-width="3" stroke-linejoin="round"/>
 <rect x="12" y="54" width="76" height="12" rx="3" fill="url(#flGold)" stroke="#0a1230" stroke-width="3"/>
 <path d="M12 66 Q50 92 88 66 Z" fill="#0f1c44" stroke="#0a1230" stroke-width="3" stroke-linejoin="round"/>
 <path d="M24 64 Q50 78 76 64" fill="none" stroke="url(#flGold)" stroke-width="3"/>
 <circle cx="50" cy="40" r="12" fill="url(#flGold)" stroke="#0a1230" stroke-width="2.4"/>
 <path d="M50 31 L53 38 L61 38.6 L55 43.6 L57 51 L50 47 L43 51 L45 43.6 L39 38.6 L47 38 Z" fill="#1c2f66"/>`,
 B:`<defs><radialGradient id="flGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#e8ffff"/><stop offset=".5" stop-color="#4fd8ff"/><stop offset="1" stop-color="#4fd8ff" stop-opacity="0"/></radialGradient></defs>
 <g transform="rotate(-24 50 50)"><rect x="6" y="36" width="76" height="9" rx="3" fill="#7a8398" stroke="#141824" stroke-width="3"/><rect x="6" y="55" width="76" height="9" rx="3" fill="#7a8398" stroke="#141824" stroke-width="3"/>
 <rect x="16" y="28" width="9" height="44" rx="3" fill="#2a3042" stroke="#141824" stroke-width="3"/><rect x="36" y="28" width="9" height="44" rx="3" fill="#2a3042" stroke="#141824" stroke-width="3"/><rect x="56" y="28" width="9" height="44" rx="3" fill="#2a3042" stroke="#141824" stroke-width="3"/>
 <path d="M18 50 H70" stroke="#4fd8ff" stroke-width="4" stroke-linecap="round"/><circle cx="88" cy="50" r="13" fill="url(#flGlow)"/></g>`,
 D:`<path d="M50 6 L58 44 L92 78 L58 70 L50 84 L42 70 L8 78 L42 44 Z" fill="#cdd5e4" stroke="#141824" stroke-width="3" stroke-linejoin="round"/>
 <path d="M50 18 L55 46 L50 56 L45 46 Z" fill="#3aa9d9" stroke="#141824" stroke-width="3" stroke-linejoin="round"/>
 <path d="M42 70 L50 84 L58 70" fill="#e8892f" stroke="#141824" stroke-width="3" stroke-linejoin="round"/>
 <path d="M22 72 L12 76 M78 72 L88 76" stroke="#8a93a6" stroke-width="3" stroke-linecap="round"/><path d="M46 90 L50 98 L54 90" fill="#ffd84a" stroke="#e8892f" stroke-width="2"/>`
};
