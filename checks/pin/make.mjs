// Writes down what the engine says today about the version 1 season. This pins behaviour, it does not say it is right. Run once: node pin/make.mjs
import {writeFileSync} from 'node:fs';import {season} from '../lib.mjs';import {snapshot} from './snapshot.mjs';
const s=season();writeFileSync(new URL('./v1.json',import.meta.url),JSON.stringify({season:s,out:JSON.parse(JSON.stringify(await snapshot(s)))}));
