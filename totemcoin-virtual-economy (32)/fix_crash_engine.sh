sed -i '45,51d' src/server/crashEngine.ts
sed -i '/this.timer = 10.0;/a \    this.crashPoint = this.forcedCrashPoint !== null ? this.forcedCrashPoint : this.generateCrashPoint();\n    this.forcedCrashPoint = null;' src/server/crashEngine.ts
