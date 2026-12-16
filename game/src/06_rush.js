// Junction Rush uses the same zone simulation, but only B changes hands.
// Claim the block once, then bank time until the rival crew neutralises it.
const RUSH_GOAL = 30, RUSH_LIMIT = 90;
function spawnLine() { return G.king ? 24 : G.rush ? 36 : W.spawnZ; }

function updateRush(dt, junction) {
  const owner = junction.owner;
  if (owner >= 0) {
    const prev = G.held[owner];
    G.held[owner] = Math.min(RUSH_GOAL, prev + dt);
    if (prev < RUSH_GOAL - 5 && G.held[owner] >= RUSH_GOAL - 5) {
      const g = gangOf(owner);
      viewEv('banner', g.code + ' NEED FIVE SECONDS', 'Only the crew holding B can score.', g.css, 2, 'bell');
    }
    if (G.held[owner] >= RUSH_GOAL) { viewEv('end', owner); return; }
  }
  if (G.time >= RUSH_LIMIT) {
    // If neither side held B, reward control of the circle, then combat.
    const margin = G.held[0] - G.held[1] || junction.prog ||
      G.heroes.reduce((n,h) => n + sideOf(h.team) * h.stats.kills, 0) ||
      G.heroes.reduce((n,h) => n + sideOf(h.team) * h.stats.dmg, 0);
    viewEv('end', margin ? (margin > 0 ? 0 : 1) : (junction.lastClaim ?? pick([0, 1])));
  }
}
