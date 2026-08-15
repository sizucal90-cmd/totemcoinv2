sed -i "/private crashPoint: number/a \\  public forcedCrashPoint: number | null = null;" src/server/crashEngine.ts
sed -i "/this.crashPoint = /c \\    this.crashPoint = this.forcedCrashPoint !== null ? this.forcedCrashPoint : this.generateCrashPoint();\n    this.forcedCrashPoint = null;" src/server/crashEngine.ts
