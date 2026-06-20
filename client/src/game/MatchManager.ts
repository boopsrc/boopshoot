export class MatchManager {
  durationMs = 3 * 60 * 1000;
  killsToWin = 10;
  startTime = 0;
  endsAt = 0;
  localKills = 0;
  localDeaths = 0;
  scores: Map<string, { kills: number; deaths: number; displayName: string; neonColor: string }> = new Map();
  finished = false;
  winnerId = '';
  respawnCountdown = 0;
  onRespawn: (() => void) | null = null;
  onMatchEnd: ((winnerId: string) => void) | null = null;
  offline = false;

  start(endsAt?: string) {
    this.finished = false;
    this.winnerId = '';
    this.localKills = 0;
    this.localDeaths = 0;
    if (endsAt) {
      this.endsAt = new Date(endsAt).getTime();
    } else {
      this.startTime = Date.now();
      this.endsAt = this.startTime + this.durationMs;
    }
  }

  getTimeLeft(): number {
    return Math.max(0, this.endsAt - Date.now());
  }

  formatTime(ms: number): string {
    const s = Math.ceil(ms / 1000);
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec.toString().padStart(2, '0')}`;
  }

  registerKill(killerId: string, victimId: string, localPlayerId: string) {
    if (this.finished) return;

    const killer = this.scores.get(killerId);
    const victim = this.scores.get(victimId);
    if (killer) killer.kills++;
    if (victim) victim.deaths++;

    if (killerId === localPlayerId) this.localKills++;
    if (victimId === localPlayerId) {
      this.localDeaths++;
      this.respawnCountdown = 3;
    }

    if (killer && killer.kills >= this.killsToWin) {
      this.endMatch(killerId);
    }
  }

  update(dt: number) {
    if (this.finished) return;
    if (this.getTimeLeft() <= 0) {
      this.endMatch(this.getTopScorer());
      return;
    }
    if (this.respawnCountdown > 0) {
      this.respawnCountdown -= dt;
      if (this.respawnCountdown <= 0) {
        this.onRespawn?.();
      }
    }
  }

  getTopScorer(): string {
    let top = '';
    let maxKills = -1;
    for (const [id, s] of this.scores) {
      if (s.kills > maxKills) {
        maxKills = s.kills;
        top = id;
      }
    }
    return top;
  }

  endMatch(winnerId: string) {
    if (this.finished) return;
    this.finished = true;
    this.winnerId = winnerId;
    this.onMatchEnd?.(winnerId);
  }

  initScores(members: { userId: string; displayName: string; neonColor: string }[]) {
    this.scores.clear();
    for (const m of members) {
      this.scores.set(m.userId, { kills: 0, deaths: 0, displayName: m.displayName, neonColor: m.neonColor });
    }
  }

  addBot(id: string, displayName: string, neonColor: string) {
    this.scores.set(id, { kills: 0, deaths: 0, displayName, neonColor });
  }
}
