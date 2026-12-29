const OUT='#0f172a';
const o=(x='')=>`stroke="${OUT}" stroke-width="1.2" stroke-linejoin="round" ${x}`;
export const CRESTS={
 sunlit:(c)=>`<path d="M12 2 L21 5 V12 Q21 19 12 22 Q3 19 3 12 V5 Z" fill="${c}" ${o()}/><ellipse cx="12" cy="11.6" rx="5.4" ry="3.2" fill="#fff" ${o('stroke-width="1"')}/><circle cx="12" cy="11.6" r="1.9" fill="${OUT}"/>`,
 frost:(c)=>`<path d="M5 21.4 V10 Q5 3 12 3 Q19 3 19 10 V21.4 L16.2 18.6 L13.8 21.2 L12 19 L10.2 21.2 L7.8 18.6 Z" fill="${c}" ${o()}/><circle cx="9.4" cy="10.4" r="1.7" fill="${OUT}"/><circle cx="14.6" cy="10.4" r="1.7" fill="${OUT}"/><path d="M10 14.4 Q12 15.8 14 14.4" fill="none" ${o('stroke-width="1"')}/>`,
 thistle:(c)=>`<g ${o()} fill="${c}">${Array.from({length:8},(_,i)=>`<rect x="10.2" y="1.4" width="3.6" height="5" transform="rotate(${i*45} 12 12)"/>`).join('')}<circle cx="12" cy="12" r="7"/></g><circle cx="12" cy="12" r="2.8" fill="${OUT}"/>`,
 starlight:(c)=>`<path d="M12 2 L20.2 6.8 V17.2 L12 22 L3.8 17.2 V6.8 Z" fill="${c}" ${o()}/><path d="M12 7.4 V12 L8 14.4 M12 12 L16 14.4" fill="none" ${o('stroke-width="1.2"')}/><circle cx="12" cy="7.4" r="1.6" fill="${OUT}"/><circle cx="8" cy="14.4" r="1.6" fill="${OUT}"/><circle cx="16" cy="14.4" r="1.6" fill="${OUT}"/>`,
 shadowbriar:(c)=>`<path d="M13.6 1.4 L5 13 H11 L9.4 22.6 L19 10.4 H13 Z" fill="${c}" ${o('stroke-width="1.3"')}/>`,
 throne:(c)=>`<g fill="none"><ellipse cx="12" cy="12" rx="10.4" ry="4" transform="rotate(-24 12 12)" stroke="${OUT}" stroke-width="3.4"/><ellipse cx="12" cy="12" rx="10.4" ry="4" transform="rotate(-24 12 12)" stroke="${c}" stroke-width="1.5"/></g><circle cx="12" cy="12" r="4.8" fill="${c}" ${o()}/><circle cx="20" cy="7.6" r="1.8" fill="${c}" ${o('stroke-width="1"')}/>`
};
export const COLORS={sunlit:'#22d3ee',frost:'#f4f8fb',thistle:'#fb923c',starlight:'#a3e635',shadowbriar:'#f472b6',throne:'#facc15'};
const HOOD={1:'#22d3ee',2:'#f472b6',3:'#a3e635'};
export const HANDS=(n)=>`
 <path d="M12 98 Q12 70 50 70 Q88 70 88 98 Z" fill="#1d2233" stroke="#0a0d16" stroke-width="3"/>
 <path d="M30 80 L50 96 L70 80" fill="none" stroke="${HOOD[n]}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
 <path d="M22 60 Q22 14 50 14 Q78 14 78 60 Q78 74 66 74 H34 Q22 74 22 60 Z" fill="#242a40" stroke="#0a0d16" stroke-width="3" stroke-linejoin="round"/>
 <ellipse cx="50" cy="52" rx="19" ry="21" fill="#e6b98f" stroke="#0a0d16" stroke-width="3"/>
 <rect x="29" y="43" width="42" height="14" rx="7" fill="#0b0f1a" stroke="#0a0d16" stroke-width="3"/>
 <path d="M35 49 H65" stroke="${HOOD[n]}" stroke-width="4" stroke-linecap="round"/>
 <path d="M42 66 H58" stroke="#0a0d16" stroke-width="3" stroke-linecap="round"/>
 <path d="M72 30 L82 22 M80 38 L90 36" stroke="${HOOD[n]}" stroke-width="2.6" stroke-linecap="round"/>`;
export const DICE={
 M:`<path d="M14 98 Q14 78 50 76 Q86 78 86 98 Z" fill="#1d2233" stroke="#0a0d16" stroke-width="3"/><path d="M36 76 L50 92 L64 76 Z" fill="#f4f1e8" stroke="#0a0d16" stroke-width="2.4"/>
 <path d="M26 44 Q26 12 50 12 Q74 12 74 44 L72 66 Q60 80 50 80 Q40 80 28 66 Z" fill="#e6b98f" stroke="#0a0d16" stroke-width="3" stroke-linejoin="round"/>
 <path d="M24 40 Q26 10 50 10 Q76 10 76 40 Q64 22 50 24 Q36 22 24 40 Z" fill="#121626" stroke="#0a0d16" stroke-width="3" stroke-linejoin="round"/>
 <path d="M26 42 H46 Q47 58 36 58 Q27 58 26 42 Z M54 42 H74 Q73 58 64 58 Q53 58 54 42 Z" fill="#0b0f1a" stroke="#0a0d16" stroke-width="3" stroke-linejoin="round"/><path d="M46 44 H54" stroke="#0a0d16" stroke-width="3"/>
 <path d="M30 46 L40 46 M58 46 L68 46" stroke="#f472b6" stroke-width="3.4" stroke-linecap="round"/><path d="M40 70 Q52 76 64 66" fill="none" stroke="#0a0d16" stroke-width="3" stroke-linecap="round"/>`,
 B:`<defs><linearGradient id="cyIce" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#bff6ff"/><stop offset="1" stop-color="#22d3ee"/></linearGradient></defs>
 <path d="M50 4 L88 26 V70 L50 94 L12 70 V26 Z" fill="#0f2a3a" stroke="#22d3ee" stroke-width="4" stroke-linejoin="round"/>
 <path d="M30 50 V38 Q30 22 50 22 Q70 22 70 38 V50" fill="none" stroke="url(#cyIce)" stroke-width="8" stroke-linecap="round"/>
 <rect x="24" y="48" width="52" height="34" rx="6" fill="url(#cyIce)" stroke="#0a0d16" stroke-width="3"/>
 <path d="M52 48 L44 62 L56 62 L46 82" fill="none" stroke="#0a0d16" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round"/>`,
 D:`<path d="M8 70 Q10 52 30 50 L40 36 Q46 32 56 32 H68 Q80 34 86 50 Q94 52 94 66 V72 H8 Z" fill="#f472b6" stroke="#0a0d16" stroke-width="3" stroke-linejoin="round"/>
 <path d="M42 40 H58 L62 50 H36 Z M64 40 H72 L82 50 H66 Z" fill="#0b0f1a" stroke="#0a0d16" stroke-width="2.6" stroke-linejoin="round"/>
 <circle cx="28" cy="74" r="11" fill="#1d2233" stroke="#0a0d16" stroke-width="3"/><circle cx="28" cy="74" r="4" fill="#9aa4bd"/><circle cx="74" cy="74" r="11" fill="#1d2233" stroke="#0a0d16" stroke-width="3"/><circle cx="74" cy="74" r="4" fill="#9aa4bd"/>
 <path d="M10 86 H92" stroke="#22d3ee" stroke-width="4" stroke-linecap="round" opacity=".9"/><path d="M4 56 H18 M2 64 H12" stroke="#22d3ee" stroke-width="3" stroke-linecap="round"/>`
};
