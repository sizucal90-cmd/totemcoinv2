sed -i "s/import { initFirestoreDB } from '.\/src\/server\/db.js';/import { initFirestoreDB, loadDB } from '.\/src\/server\/db.js';/g" server.ts
sed -i "s/const { loadDB } = require('.\/src\/server\/db.js');//g" server.ts
