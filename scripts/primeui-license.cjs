// PrimeUI uses a browser license. Never put server credentials here.
const fs = require('node:fs');
const key = process.env.PRIMEUI_LICENSE_KEY?.trim();
if (key) {
    const index = 'dist/clinic-frontend/index.html';
    const escaped = key.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    const html = fs.readFileSync(index, 'utf8');
    if (!html.includes('</head>')) throw new Error('Cannot configure PrimeUI without an HTML head.');
    fs.writeFileSync(index, html.replace('</head>', '<meta name="primeui-license" content="' + escaped + '"></head>'));
} else {
    console.warn('PrimeUI license unavailable. Set PRIMEUI_LICENSE_KEY before deployment.');
}
