sed -i "/const houseEdge = db.game_settings.house_edge_percent || 3;/a \\
  if (db.system_state?.quantum_skew) {\\
     // If quantum skew is active, occasionally move an unrevealed mine to the clicked spot!\\
     if (!actualIsMine && Math.random() < 0.20) {\\
        const unrevealedMines = session.mine_locations.filter(m => !session.revealed_tiles.includes(m));\\
        if (unrevealedMines.length > 0) {\\
           session.mine_locations = session.mine_locations.filter(m => m !== unrevealedMines[0]);\\
           session.mine_locations.push(idx);\\
           actualIsMine = true;\\
        }\\
     }\\
  }\\
" src/server/routes.ts
