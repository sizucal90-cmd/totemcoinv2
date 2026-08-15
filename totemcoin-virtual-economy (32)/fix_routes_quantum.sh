# Remove the bad block
sed -i '/if (db.system_state?.quantum_skew) {/,/}/d' src/server/routes.ts
# And remove the empty trailing braces or lines left by my bad regex
sed -i '/if (!actualIsMine && Math.random() < 0.20) {/,/}/d' src/server/routes.ts
