sed -i "s/quantum_skew: boolean;/quantum_skew: boolean;\n  house_liquidity: number;/g" src/server/db.ts
sed -i "s/quantum_skew: false }/quantum_skew: false, house_liquidity: 10000000 }/g" src/server/db.ts
