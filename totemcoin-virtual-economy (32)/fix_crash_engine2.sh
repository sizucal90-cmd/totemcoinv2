sed -i '/this.forcedCrashPoint = null;/d' src/server/crashEngine.ts
sed -i '/const houseEdge = 0.04;/d' src/server/crashEngine.ts
sed -i '/const r = Math.random();/d' src/server/crashEngine.ts
sed -i '/\/\/ 1 \/ (1 - r) with edge/d' src/server/crashEngine.ts

sed -i '/private reset() {/i \
  public forceNextMultiplier(multiplier: number) {\
    this.forcedCrashPoint = multiplier;\
  }\
\
  private generateCrashPoint() {\
    const houseEdge = 0.04;\
    const r = Math.random();\
    const e = 100 * (1 - houseEdge);\
    let point = Math.max(1.00, Math.floor((e / (1 - r))) / 100);\
    if (point > 1000) point = 1000;\
    return point;\
  }' src/server/crashEngine.ts

sed -i '/this.pendingPlayers = \[\];/a \
    this.crashPoint = this.forcedCrashPoint !== null ? this.forcedCrashPoint : this.generateCrashPoint();\
    this.forcedCrashPoint = null;' src/server/crashEngine.ts
