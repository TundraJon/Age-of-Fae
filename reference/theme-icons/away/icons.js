const OUT='#0f172a';
const o=(x='')=>`stroke="${OUT}" stroke-width="1.2" stroke-linejoin="round" ${x}`;
export const CRESTS={
 sunlit:(c)=>`<circle cx="12" cy="12" r="9.2" fill="${c}" ${o()}/><path d="M6.6 7.4 Q9.8 5.6 11.4 8 Q10.4 10.6 8 11 Q6.2 10 6.6 7.4 Z M13 12.6 Q16.6 11.6 18.4 14.6 Q17 18 14 17.4 Q12.2 15 13 12.6 Z" fill="#2f9a52" ${o('stroke-width="1"')}/>`,
 frost:(c)=>`<circle cx="12" cy="12" r="9.2" fill="${c}" ${o()}/><path d="M5.6 18.4 L10.6 9 L13 13.4 L15 10.6 L18.6 18.4 Z" fill="${OUT}" fill-opacity=".7"/>`,
 thistle:(c)=>`<circle cx="12" cy="12" r="9.2" fill="${c}" ${o()}/><path d="M5.8 8.6 Q12 20 18.2 8.6 L15.4 10.2 Q12 14.6 8.6 10.2 Z" fill="${OUT}" fill-opacity=".8"/><path d="M5.8 8.6 L7.6 5.6 M18.2 8.6 L16.4 5.6" fill="none" stroke="${OUT}" stroke-width="1.6" stroke-linecap="round"/>`,
 starlight:(c)=>`<circle cx="12" cy="12" r="9.2" fill="${c}" ${o()}/><path d="M12 6.8 A5.2 5.2 0 1 1 6.8 12 A3.2 3.2 0 1 1 12 8.8" fill="none" stroke="${OUT}" stroke-width="1.6" stroke-linecap="round"/>`,
 shadowbriar:(c)=>`<circle cx="12" cy="12" r="9.2" fill="${c}" ${o()}/><path d="M12 5.8 L17.4 17 H6.6 Z" fill="${OUT}" fill-opacity=".75"/><path d="M12 9.6 L14.2 14.6 H9.8 Z" fill="${c}"/>`,
 throne:(c)=>`<path d="M5.4 17.6 Q2.4 17.6 2.8 14.4 Q3.2 11.8 6 12 Q6.6 8.4 10.4 8.6 Q12.6 5.4 16 7.4 Q19.4 7 20 10.8 Q22.4 11.8 21.4 14.8 Q21 17.6 18.2 17.6 Z" fill="${c}" ${o()}/><path d="M10 17.6 V10.6 H14 V17.6 M11 8 V6 M13 8 V6" fill="none" ${o('stroke-width="1.2"')}/><rect x="11" y="12.4" width="2" height="2.4" fill="${OUT}"/>`
};
export const COLORS={sunlit:'#4f95e8',frost:'#fb923c',thistle:'#e5484d',starlight:'#b072d1',shadowbriar:'#a3c44a',throne:'#f4f8fb'};
