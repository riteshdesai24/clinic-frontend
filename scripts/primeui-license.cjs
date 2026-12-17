// PrimeUI uses a browser license. Never put server credentials here.
const fs = require('node:fs');
const key = process.env.PRIMEUI_LICENSE_KEY?.trim();
const local = process.argv.includes('--local');
const input = local ? 'src/index.html' : 'dist/clinic-frontend/index.html';
const output = local ? 'src/index.local.html' : input;
let html = fs.readFileSync(input, 'utf8');
if (key) {
    const escaped = key.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    if (!html.includes('</head>')) throw new Error('Cannot configure PrimeUI without an HTML head.');
    html = html.replace('</head>', '<meta name="primeui-license" content="' + escaped + '"></head>');
} else {
    console.warn('PrimeUI license unavailable. Set PRIMEUI_LICENSE_KEY before deployment.');
}
if (local || key) fs.writeFileSync(output, html);
