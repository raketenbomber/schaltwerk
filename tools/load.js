// Lädt den Simulationskern in Node (für Tests)
const fs = require('fs'), path = require('path'), vm = require('vm');
const files = ['core.js', 'elements.js', 'mcu.js', 'plc.js', 'io.js', 'rnet.js', 'gauss.js', 'examples.js'];
const src = files.filter(f => fs.existsSync(path.join(__dirname, '../js', f)))
  .map(f => fs.readFileSync(path.join(__dirname, '../js', f), 'utf8').replace(/^if \(typeof module.*$/gm, '')).join('\n;\n');
const ctx = { console, Math, setTimeout, TextEncoder, TextDecoder, btoa: s => Buffer.from(s, 'binary').toString('base64'), atob: s => Buffer.from(s, 'base64').toString('binary') };
vm.createContext(ctx);
vm.runInContext(src + '\n;globalThis.__x = {setMcuLog: f => { mcuLog = f; }, Sim, ELS, El, D, fmtSI, parseSI, compileST, arduinoToJS, compileArduino, ' +
  (src.includes('function serialize') ? 'serialize, deserialize, importFalstad, lzDecompressURI, ' : '') +
  (src.includes('const EXAMPLES') ? 'EXAMPLES, ' : '') + 'equivResistance, rnetExpr, buildNodal, gaussSolve, gaussScheme, ' + '};', ctx);
module.exports = ctx.__x;
