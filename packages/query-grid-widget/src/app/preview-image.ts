/**
 * Widget-catalog thumbnail: a sketch of a list with a text, a badge and a progress column.
 * A `previewImage` renders as a standalone `<img>`, so it uses literal colors.
 */
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180" width="320" height="180">
<rect width="320" height="180" rx="6" fill="#ffffff"/>
<rect x="12" y="12" width="296" height="22" rx="3" fill="#f2f3f4"/>
<rect x="22" y="20" width="60" height="6" rx="3" fill="#8a9199"/>
<rect x="122" y="20" width="44" height="6" rx="3" fill="#8a9199"/>
<rect x="212" y="20" width="52" height="6" rx="3" fill="#8a9199"/>
<g fill="#1776bf">
<rect x="22" y="50" width="70" height="7" rx="3"/><rect x="22" y="84" width="58" height="7" rx="3"/>
<rect x="22" y="118" width="76" height="7" rx="3"/><rect x="22" y="152" width="64" height="7" rx="3"/>
</g>
<rect x="122" y="46" width="54" height="15" rx="7" fill="#d6ecd2"/><rect x="130" y="51" width="38" height="5" rx="2" fill="#2e7d32"/>
<rect x="122" y="80" width="54" height="15" rx="7" fill="#fdecc8"/><rect x="130" y="85" width="38" height="5" rx="2" fill="#8a5a00"/>
<rect x="122" y="114" width="54" height="15" rx="7" fill="#d6ecd2"/><rect x="130" y="119" width="38" height="5" rx="2" fill="#2e7d32"/>
<rect x="122" y="148" width="54" height="15" rx="7" fill="#e6e8ea"/><rect x="130" y="153" width="38" height="5" rx="2" fill="#5b636b"/>
<g fill="#e6e8ea"><rect x="212" y="50" width="84" height="7" rx="3"/><rect x="212" y="84" width="84" height="7" rx="3"/>
<rect x="212" y="118" width="84" height="7" rx="3"/><rect x="212" y="152" width="84" height="7" rx="3"/></g>
<rect x="212" y="50" width="70" height="7" rx="3" fill="#1776bf"/><rect x="212" y="84" width="22" height="7" rx="3" fill="#d32f2f"/>
<rect x="212" y="118" width="48" height="7" rx="3" fill="#1776bf"/><rect x="212" y="152" width="36" height="7" rx="3" fill="#f0a30a"/>
<g stroke="#eceff1"><line x1="12" y1="70" x2="308" y2="70"/><line x1="12" y1="104" x2="308" y2="104"/><line x1="12" y1="138" x2="308" y2="138"/></g>
</svg>`;

export const PREVIEW_IMAGE = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
