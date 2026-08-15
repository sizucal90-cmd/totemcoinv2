sed -i "/const houseEdge = 0.04;/a \\
    const db = loadDB();\\
    const skew = db.system_state?.quantum_skew ? 0.15 : 0; // 15% house edge on quantum skew" src/server/crashEngine.ts
sed -i "s/const e = 100 \* (1 - houseEdge);/const e = 100 \* (1 - (houseEdge + skew));/" src/server/crashEngine.ts
