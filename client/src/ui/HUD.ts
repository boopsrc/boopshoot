import type { MatchManager } from '../game/MatchManager';

export class HUD {
  el: HTMLElement;
  hpEl: HTMLElement;
  killsEl: HTMLElement;
  timerEl: HTMLElement;
  scoreboardEl: HTMLElement;
  crosshairEl: HTMLElement;
  respawnEl: HTMLElement;
  clickEl: HTMLElement;
  scoreboardFullEl: HTMLElement;
  scoreboardFullBody: HTMLElement;
  private scoreboardVisible = false;

  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'hud';
    this.el.innerHTML = `
      <div class="hud-top">
        <div class="hud-stat">HP: <span id="hud-hp">100</span></div>
        <div class="hud-stat">K/D: <span id="hud-kd">0/0</span></div>
        <div class="hud-stat">Tempo: <span id="hud-timer">3:00</span></div>
      </div>
      <div class="crosshair"></div>
      <div class="scoreboard" id="scoreboard"><h4>Placar</h4><div id="scores"></div></div>
      <div class="respawn-overlay hidden" id="respawn"><h2>Respawn: <span id="respawn-count">3</span></h2></div>
      <div class="click-to-play" id="click-play"><p>Clique para jogar</p></div>
      <div class="scoreboard-full hidden" id="scoreboard-full">
        <h3>Placar</h3>
        <div class="sbf-row sbf-head">
          <span>Jogador</span><span>Kills</span><span>Deaths</span><span>KD</span>
        </div>
        <div id="scoreboard-full-body"></div>
      </div>
    `;
    document.body.appendChild(this.el);
    this.hpEl = this.el.querySelector('#hud-hp')!;
    this.killsEl = this.el.querySelector('#hud-kd')!;
    this.timerEl = this.el.querySelector('#hud-timer')!;
    this.scoreboardEl = this.el.querySelector('#scores')!;
    this.crosshairEl = this.el.querySelector('.crosshair')!;
    this.respawnEl = this.el.querySelector('#respawn')!;
    this.clickEl = this.el.querySelector('#click-play')!;
    this.scoreboardFullEl = this.el.querySelector('#scoreboard-full')!;
    this.scoreboardFullBody = this.el.querySelector('#scoreboard-full-body')!;
  }

  showScoreboard() {
    this.scoreboardVisible = true;
    this.scoreboardFullEl.classList.remove('hidden');
  }

  hideScoreboard() {
    this.scoreboardVisible = false;
    this.scoreboardFullEl.classList.add('hidden');
  }

  private renderScoreboardFull(match: MatchManager) {
    const rows = [...match.scores.values()]
      .sort((a, b) => b.kills - a.kills)
      .map(s => {
        const kd = s.deaths === 0 ? s.kills.toFixed(2) : (s.kills / s.deaths).toFixed(2);
        return `<div class="sbf-row">
          <span style="color:${s.neonColor}">${s.displayName}</span>
          <span>${s.kills}</span>
          <span>${s.deaths}</span>
          <span>${kd}</span>
        </div>`;
      })
      .join('');
    this.scoreboardFullBody.innerHTML = rows;
  }

  hideClickPrompt() {
    this.clickEl.classList.add('hidden');
  }

  showClickPrompt() {
    this.clickEl.classList.remove('hidden');
  }

  setupClickToPlay(canvas: HTMLCanvasElement) {
    this.clickEl.addEventListener('click', () => {
      this.hideClickPrompt();
      if (document.pointerLockElement !== canvas) {
        canvas.requestPointerLock();
      }
    });
  }

  update(hp: number, match: MatchManager) {
    this.hpEl.textContent = String(Math.max(0, hp));
    this.killsEl.textContent = `${match.localKills}/${match.localDeaths}`;
    this.timerEl.textContent = match.formatTime(match.getTimeLeft());

    if (match.respawnCountdown > 0) {
      this.respawnEl.classList.remove('hidden');
      this.hideClickPrompt();
      (this.el.querySelector('#respawn-count')!).textContent = Math.ceil(match.respawnCountdown).toString();
    } else {
      this.respawnEl.classList.add('hidden');
    }

    if (hp <= 0) {
      this.hideClickPrompt();
    }

    const rows = [...match.scores.entries()]
      .sort((a, b) => b[1].kills - a[1].kills)
      .map(([, s]) => `<div class="score-row"><span style="color:${s.neonColor}">${s.displayName}</span><span>${s.kills}/${s.deaths}</span></div>`)
      .join('');
    this.scoreboardEl.innerHTML = rows;

    if (this.scoreboardVisible) {
      this.renderScoreboardFull(match);
    }
  }

  destroy() {
    this.el.remove();
  }
}

export function showGameOver(winnerName: string, scores: { displayName: string; kills: number; deaths: number; neonColor: string }[], onBack: () => void) {
  const el = document.createElement('div');
  el.className = 'game-over-overlay';
  el.innerHTML = `
    <h2>Fim de Partida</h2>
    <p>Vencedor: <strong style="color:var(--cyan)">${winnerName}</strong></p>
    <div class="scores">
      ${scores.map(s => `<div>${s.displayName}: ${s.kills} kills / ${s.deaths} deaths</div>`).join('')}
    </div>
    <button class="primary" id="back-btn">Voltar</button>
  `;
  document.body.appendChild(el);
  el.querySelector('#back-btn')!.addEventListener('click', () => {
    el.remove();
    onBack();
  });
}
