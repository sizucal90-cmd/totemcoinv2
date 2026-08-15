sed -i "/export interface DatabaseSchema/i \\
export interface SystemStateDB {\\
  maintenance_mode: boolean;\\
  withdrawals_frozen: boolean;\\
  god_mode: boolean;\\
  quantum_skew: boolean;\\
}\\
" src/server/db.ts
sed -i "s/forum_posts: ForumPostDB\[\];/forum_posts: ForumPostDB\[\];\n  system_state: SystemStateDB;/g" src/server/db.ts
sed -i "s/forum_posts: \[\],/forum_posts: \[\],\n    system_state: { maintenance_mode: false, withdrawals_frozen: false, god_mode: false, quantum_skew: false },/g" src/server/db.ts
