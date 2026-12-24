/* Line icons: one 1.15-unit stroke on a 16×16 grid. Layer shapes in Spin and Orbit are solid.
   The Layers panel uses a slightly thinner stroke so these sit with the other icons there. */
var LM_ICON_STROKE = 'fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
var LM_ICON_STROKE_THIN = 'fill="none" stroke="currentColor" stroke-width="0.95" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
var LM_ICONS = {
    keys: '<svg viewBox="0 0 16 16" ' + LM_ICON_STROKE + '><path d="M8 2 11.4 5.4 8 8.8 4.6 5.4Z"/><path d="M2.2 12.4h9.6M10 10.6l2 1.8-2 1.8"/></svg>',
    keysPing: '<svg viewBox="0 0 16 16" ' + LM_ICON_STROKE + '><path d="M8 2 11.4 5.4 8 8.8 4.6 5.4Z"/><path d="M3.2 12.4h9.6M4.2 10.6l-2 1.8 2 1.8M11.8 10.6l2 1.8-2 1.8"/></svg>',
    wiggle: '<svg viewBox="0 0 16 16" ' + LM_ICON_STROKE + '><rect x="4.2" y="2.8" width="7.6" height="10.4" rx="1.3"/><path d="M2.2 5 1.2 8l1 3M13.8 5l1 3-1 3"/></svg>',
    wiggle3d: '<svg viewBox="0 0 16 16" ' + LM_ICON_STROKE + '><path d="M8 2.6 12.5 5.1 8 7.6 3.5 5.1Z"/><path d="M3.5 5.1v5.6L8 13.2V7.6M12.5 5.1v5.6L8 13.2"/><path d="M2.2 5 1.2 8l1 3M13.8 5l1 3-1 3"/></svg>',
    spin: '<svg viewBox="0 0 16 16" ' + LM_ICON_STROKE + '><circle cx="8" cy="8" r="5.6" stroke-dasharray="1.3 1.7"/><path d="M7 8h2M8 7v2"/><rect x="10.6" y="1.9" width="3.6" height="3.6" rx=".7" fill="currentColor"/></svg>',
    orbit: '<svg viewBox="0 0 16 16" ' + LM_ICON_STROKE + '><ellipse cx="8" cy="8.6" rx="6.4" ry="2.7" transform="rotate(-14 8 8.6)" stroke-dasharray="1.3 1.7"/><path d="M8 3v11.2" stroke-dasharray="1 1.6"/><path d="M7 8.6h2"/><path d="M11.4 9.2l2.6-1 .6 2.8-2.6 1Z" fill="currentColor"/></svg>',
    item: '<svg viewBox="0 0 16 16" ' + LM_ICON_STROKE + '><rect x="3.4" y="2" width="9.2" height="7" rx="1.2"/><path d="M7.1 3.9v3.2l2.6-1.6Z" fill="currentColor"/><path d="M3.4 12.4h9M10.6 10.6l2 1.8-2 1.8"/></svg>',
    itemPing: '<svg viewBox="0 0 16 16" ' + LM_ICON_STROKE + '><rect x="3.4" y="2" width="9.2" height="7" rx="1.2"/><path d="M7.1 3.9v3.2l2.6-1.6Z" fill="currentColor"/><path d="M3.2 12.4h9.6M4.2 10.6l-2 1.8 2 1.8M11.8 10.6l2 1.8-2 1.8"/></svg>',
    marks: '<svg viewBox="0 0 16 16" ' + LM_ICON_STROKE + '><path d="M2.6 2.2h3v2.8L4.1 6.4 2.6 5Z"/><path d="M10.4 2.2h3V5l-1.5 1.4L10.4 5Z"/><path d="M4.1 6.4v2.4M11.9 6.4v2.4"/><path d="M4.1 12.4h6.4M9.9 10.6l2 1.8-2 1.8"/></svg>',
    trash: '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M6 1.5h4a.5.5 0 0 1 .5.5v1H13a.5.5 0 0 1 0 1h-.6l-.7 9.6A1.5 1.5 0 0 1 10.2 15H5.8a1.5 1.5 0 0 1-1.5-1.4L3.6 4H3a.5.5 0 0 1 0-1h2.5V2a.5.5 0 0 1 .5-.5zm.5 1.5h3v-.5h-3V3zM4.6 4l.7 9.5a.5.5 0 0 0 .5.5h4.4a.5.5 0 0 0 .5-.5l.7-9.5H4.6zm1.9 1.5a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5zm3 0a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5z"/></svg>'
};

var LM_LKS_ICONS = {
    keys: '<svg viewBox="0 0 16 16" ' + LM_ICON_STROKE_THIN + '><path d="M8 2 11.4 5.4 8 8.8 4.6 5.4Z"/><path d="M2.2 12.4h9.6M10 10.6l2 1.8-2 1.8"/></svg>',
    keysPing: '<svg viewBox="0 0 16 16" ' + LM_ICON_STROKE_THIN + '><path d="M8 2 11.4 5.4 8 8.8 4.6 5.4Z"/><path d="M3.2 12.4h9.6M4.2 10.6l-2 1.8 2 1.8M11.8 10.6l2 1.8-2 1.8"/></svg>',
    wiggle: '<svg viewBox="0 0 16 16" ' + LM_ICON_STROKE_THIN + '><rect x="4.2" y="2.8" width="7.6" height="10.4" rx="1.3"/><path d="M2.2 5 1.2 8l1 3M13.8 5l1 3-1 3"/></svg>',
    item: '<svg viewBox="0 0 16 16" ' + LM_ICON_STROKE_THIN + '><rect x="3.4" y="2" width="9.2" height="7" rx="1.2"/><path d="M7.1 3.9v3.2l2.6-1.6Z" fill="currentColor"/><path d="M3.4 12.4h9M10.6 10.6l2 1.8-2 1.8"/></svg>',
    itemPing: '<svg viewBox="0 0 16 16" ' + LM_ICON_STROKE_THIN + '><rect x="3.4" y="2" width="9.2" height="7" rx="1.2"/><path d="M7.1 3.9v3.2l2.6-1.6Z" fill="currentColor"/><path d="M3.2 12.4h9.6M4.2 10.6l-2 1.8 2 1.8M11.8 10.6l2 1.8-2 1.8"/></svg>',
    trash: '<svg viewBox="0 0 16 16" ' + LM_ICON_STROKE_THIN + '><path d="M3.3 4.2h9.4"/><path d="M6.2 4.2V3.1h3.6v1.1"/><path d="M4.5 4.2l.5 8.2c.06.55.52.95 1.07.95h3.86c.55 0 1.01-.4 1.07-.95l.5-8.2"/><path d="M6.8 6.4v4.3M9.2 6.4v4.3"/></svg>'
};
