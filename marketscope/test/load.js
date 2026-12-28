const fs = require('fs'), path = require('path'); require('../engine.js');
exports.load = (dir, k) => fs.readdirSync(dir).filter(f => f.startsWith(k + '-')).sort().flatMap(f => fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n').slice(1).map(r => { const i = r.indexOf(','); return { date: r.slice(0, i), ...MS.unpack(r.slice(i + 1), MS.MARKETS[k].tick) }; }));
