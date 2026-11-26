// hud.js — the instrument panel: DOM gauges for altitude, speed and heading,
// tank / fuel / hull bars, the target-field readout, the workday clock and
// the centre warning line. Pure display: main.js feeds it a state snapshot.

export class Hud {
  constructor() {
    this.el = {};
    for (const id of ['g-alt', 'g-spd', 'g-hdg', 'clock', 'dayfill', 'fieldline',
      'covfill', 'msg', 'tankfill', 'fuelfill', 'hullfill', 'tankpct', 'fuelpct',
      'hullpct', 'score', 'acres', 'warn', 'startcard', 'endcard', 'end-title',
      'end-sub', 'end-fields', 'end-acres', 'end-hull', 'end-score']) {
      this.el[id] = document.getElementById(id);
    }
    this.warnUntil = 0;
  }

  setMessage(text) { this.el.msg.textContent = text; }

  warn(text, amber, now, holdSeconds = 1.1) {
    const w = this.el.warn;
    w.textContent = text;
    w.className = amber ? 'amber' : '';
    w.style.display = 'block';
    this.warnUntil = now + holdSeconds;
  }

  update(s, now) {
    const e = this.el;
    e['g-alt'].textContent = Math.max(0, Math.round((s.altitude - 1.6) * 3.281));
    e['g-spd'].textContent = Math.round(s.speed * 1.944);
    const hdg = ((360 - s.heading * 180 / Math.PI) % 360 + 360) % 360;
    e['g-hdg'].textContent = String(Math.round(hdg)).padStart(3, '0');
    // workday 06:00 -> 18:00 across the day length
    const dayMin = 360 + s.dayFraction * 720;
    const hh = String(Math.floor(dayMin / 60)).padStart(2, '0');
    const mm = String(Math.floor(dayMin % 60)).padStart(2, '0');
    e.clock.textContent = hh + ':' + mm;
    e.dayfill.style.width = (s.dayFraction * 100).toFixed(1) + '%';
    // target field
    if (s.target) {
      e.fieldline.innerHTML = s.target.name + ' · ' + s.target.crop +
        ' — <b>' + Math.round(s.target.coverage * 100) + '%</b> dusted';
      e.covfill.style.width = (s.target.coverage * 100).toFixed(1) + '%';
    } else {
      e.fieldline.innerHTML = 'All fields dusted — nice work!';
      e.covfill.style.width = '100%';
    }
    e.tankfill.style.width = s.tank + '%';
    e.fuelfill.style.width = s.fuel + '%';
    e.hullfill.style.width = s.hull + '%';
    e.tankpct.textContent = Math.round(s.tank) + '%';
    e.fuelpct.textContent = Math.round(s.fuel) + '%';
    e.hullpct.textContent = Math.round(s.hull) + '%';
    e.score.textContent = Math.round(s.score).toLocaleString('en-US');
    e.acres.textContent = s.acres.toFixed(1) + ' acres · ' + s.fieldsDone + '/' + s.fieldsGoal + ' fields';
    if (now > this.warnUntil) e.warn.style.display = 'none';
  }

  showStart(visible) { this.el.startcard.style.display = visible ? 'flex' : 'none'; }

  showEnd(stats) {
    const e = this.el;
    e['end-title'].textContent = stats.title;
    e['end-sub'].textContent = stats.sub;
    e['end-fields'].textContent = stats.fieldsDone + ' / ' + stats.fieldsGoal;
    e['end-acres'].textContent = stats.acres.toFixed(1);
    e['end-hull'].textContent = Math.round(stats.hull) + '%';
    e['end-score'].textContent = Math.round(stats.score).toLocaleString('en-US');
    e.endcard.style.display = 'flex';
  }

  hideEnd() { this.el.endcard.style.display = 'none'; }
}
