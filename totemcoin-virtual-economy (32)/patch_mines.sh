sed -i "/const isMine = session.mine_locations.includes(idx);/a \\
  let actualIsMine = isMine;\\
  if (actualIsMine && db.system_state?.god_mode) {\\
    // Move the mine to an unrevealed, non-clicked spot\\
    const availableSpots = Array.from({length: 25}, (_, i) => i).filter(i => i !== idx && !session.revealed_tiles.includes(i) && !session.mine_locations.includes(i));\\
    if (availableSpots.length > 0) {\\
      session.mine_locations = session.mine_locations.filter(m => m !== idx);\\
      session.mine_locations.push(availableSpots[0]);\\
      actualIsMine = false;\\
    }\\
  }\\
" src/server/routes.ts
sed -i "s/if (isMine) {/if (actualIsMine) {/g" src/server/routes.ts
