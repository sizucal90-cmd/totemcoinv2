sed -i '/const houseEdge = db.game_settings.house_edge_percent || 3;/!b;n;c \ ' src/server/routes.ts
sed -i '/const houseEdge = db.game_settings.house_edge_percent || 3;/!b;n;n;c \ ' src/server/routes.ts
