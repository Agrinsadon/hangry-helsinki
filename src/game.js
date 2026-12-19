// game.js
// All the game logic and state. No drawing and no page code live here, which
// keeps it easy to read and easy to test. render.js draws this state, main.js
// wires it to the page.

import {
  W, H, CARRY_CAP, DASH, DIFFICULTIES, RESTAURANTS, TRAM_LANES, TRAM_LEN,
  DISHES, HAPPY, COLD, CRASH, GULL, COLORS, POWERUP, POWERUP_TYPES,
} from './config.js';

// Small maths helpers
const rand  = (a, b) => a + Math.random() * (b - a);
const pick  = (arr) => arr[(Math.random() * arr.length) | 0];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const dist  = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

export class Game {
  constructor(difficultyKey) {
    this.diff = DIFFICULTIES[difficultyKey];
    this.reset();
  }

  // Put everything back to a fresh start
  reset() {
    const d = this.diff;
    this.player   = { x: W / 2, y: H / 2, vx: 0, vy: 0, ang: 0, stun: 0, trail: [],
                      dashT: 0,     // seconds left in the current dash
                      dashCd: 0 };  // seconds until the next dash is allowed
    this.orders   = [];                       // every order currently in play
    this.carry    = [];                       // orders the courier is holding
    this.waiting  = RESTAURANTS.map(() => []); // orders queued at each restaurant
    this.gulls    = [];
    this.powerups = [];                       // power ups lying on the map
    this.active   = { coffee: 0, bag: 0 };    // seconds left of each effect, 0 = off
    this.powerupT = rand(POWERUP.spawn[0], POWERUP.spawn[1]); // seconds to the next one
    this.parts    = [];   // particle effects
    this.floats   = [];   // floating score / speech text
    this.events   = [];   // sound names, drained by main.js each frame
    this.shake    = 0;    // screen shake amount

    // Build the trams this difficulty uses
    this.trams = TRAM_LANES.slice(0, d.trams).map((l) => ({ ...l, p: rand(0, 900) }));

    this.snow     = d.snow;
    this.score    = 0;
    this.combo    = 1;
    this.comboT   = 0;
    this.patience = d.patience;
    this.patienceMax = d.patience;
    this.time     = 0;
    this.spawnT   = 0;
    this.gullT    = rand(d.gull[0], d.gull[1]);
    this.over     = false;

    for (let i = 0; i < 3; i++) this.spawnOrder();
  }

  // Create a new order waiting at a random restaurant, going to a random spot
  spawnOrder() {
    const ri = (Math.random() * RESTAURANTS.length) | 0;
    const r = RESTAURANTS[ri];
    let dx, dy;
    do { dx = rand(60, W - 60); dy = rand(60, H - 90); }
    while (dist(dx, dy, r.x, r.y) < 160);
    const order = { ri, dx, dy, col: pick(COLORS), dish: pick(DISHES), picked: false, heat: 1, wait: 0 };
    this.orders.push(order);
    this.waiting[ri].push(order);
  }

  // Put a random power up on the map, away from the restaurants and the player
  spawnPowerup() {
    const avoid = [...RESTAURANTS, this.player];
    let x, y;
    do { x = rand(60, W - 60); y = rand(60, H - 90); }
    while (avoid.some((a) => dist(x, y, a.x, a.y) < POWERUP.clearance));
    this.powerups.push({ type: pick(Object.keys(POWERUP_TYPES)), x, y, life: POWERUP.life });
  }

  // ---- main update, called once per frame -----------------------------------
  // dt    seconds since last frame
  // steer the point the scooter drives toward (the cursor)
  // keys  { up, down, left, right } for optional keyboard steering
  update(dt, steer, keys) {
    if (this.over) return;
    this.time += dt;
    this._move(dt, steer, keys);
    this._trams(dt);
    this._gulls(dt);
    this._powerups(dt);
    this._orders(dt);
    this._effects(dt);
    if (this.patience <= 0) this._end();
  }

  // Start a dash, if one is allowed right now. main.js calls this on space.
  dash() {
    const p = this.player;
    if (this.over || p.stun > 0 || p.dashT > 0 || p.dashCd > 0) return;
    p.dashT = DASH.time;
    p.dashCd = DASH.cooldown;   // starts counting down once the burst is over
  }

  // Scooter movement. Velocity eases toward the target so it feels smooth.
  _move(dt, steer, keys) {
    const p = this.player;
    const base = this.diff.maxSpeed * (this.snow ? 0.82 : 1);
    const boost = this.active.coffee > 0 ? POWERUP_TYPES.coffee.boost : 1;
    const maxSpeed = (base + Math.min(60, this.time * 1.5)) * boost; // city speeds up over time

    const kx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    const ky = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);

    let tx, ty;
    if (kx || ky) {
      const m = Math.hypot(kx, ky) || 1;
      tx = (kx / m) * maxSpeed; ty = (ky / m) * maxSpeed;
    } else {
      const ox = steer.x - p.x, oy = steer.y - p.y, dd = Math.hypot(ox, oy) || 1;
      const sp = Math.min(maxSpeed, dd * 4.5);  // slow down as you reach the cursor
      tx = (ox / dd) * sp; ty = (oy / dd) * sp;
    }

    // the cooldown waits for the burst to finish, then counts down
    if (p.dashT <= 0 && p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt);

    if (p.stun > 0) {
      p.stun -= dt;                       // after a crash you briefly lose control
    } else if (p.dashT > 0) {
      p.dashT -= dt;                      // dashing: full speed the way we face, no steering
      p.vx = Math.cos(p.ang) * DASH.speed;
      p.vy = Math.sin(p.ang) * DASH.speed;
    } else {
      p.vx += (tx - p.vx) * Math.min(1, dt * 7);
      p.vy += (ty - p.vy) * Math.min(1, dt * 7);
    }
    p.x = clamp(p.x + p.vx * dt, 16, W - 16);
    p.y = clamp(p.y + p.vy * dt, 16, H - 16);
    if (Math.hypot(p.vx, p.vy) > 12) p.ang = Math.atan2(p.vy, p.vx);

    p.trail.push({ x: p.x, y: p.y });
    if (p.trail.length > 14) p.trail.shift();
  }

  // Move trams and check if the scooter drove into one
  _trams(dt) {
    const p = this.player;
    for (const tr of this.trams) {
      const span = tr.axis === 'h' ? W : H;
      tr.p += this.diff.tramSpeed * (1 + this.time * 0.012) * tr.dir * dt;
      if (tr.p > span + TRAM_LEN) tr.p = -TRAM_LEN;
      if (tr.p < -TRAM_LEN) tr.p = span + TRAM_LEN;

      const box = this._tramBox(tr);
      const hit = p.x > box.x - 14 && p.x < box.x + box.w + 14 &&
                  p.y > box.y - 14 && p.y < box.y + box.h + 14;
      if (hit && p.stun <= 0) {
        p.stun = 0.55; p.vx *= -0.5; p.vy *= -0.5;
        p.dashT = 0;                      // a crash ends the dash
        this.combo = 1; this.comboT = 0; this.shake = 14;
        this._burst(p.x, p.y, '#ff5d78', 14);
        this._float(p.x, p.y - 24, pick(CRASH), '#ff5d78');
        this.events.push('crash');
      }
    }
  }

  _tramBox(tr) {
    if (tr.axis === 'h') return { x: tr.p, y: tr.lane - 13, w: TRAM_LEN, h: 26 };
    return { x: tr.lane - 13, y: tr.p, w: 26, h: TRAM_LEN };
  }

  // Seagulls dive at you and steal a carried order
  _gulls(dt) {
    const p = this.player;
    this.gullT -= dt;
    if (this.gullT <= 0 && this.carry.length > 0) {
      this.gullT = rand(this.diff.gull[0], this.diff.gull[1]);
      this.gulls.push({ x: rand(0, W), y: -20, state: 'dive', life: 4 });
    }
    for (const g of this.gulls) {
      if (g.state === 'dive') {
        const ox = p.x - g.x, oy = p.y - g.y, dd = Math.hypot(ox, oy) || 1;
        g.x += (ox / dd) * 260 * dt; g.y += (oy / dd) * 260 * dt;
        if (dd < 22 && this.carry.length) {
          const stolen = this.carry.splice((Math.random() * this.carry.length) | 0, 1)[0];
          this.orders = this.orders.filter((o) => o !== stolen);
          g.state = 'flee';
          this.patience = clamp(this.patience - 6, 0, this.patienceMax);
          this._burst(g.x, g.y, '#ffffff', 10);
          this._float(g.x, g.y - 16, pick(GULL), '#ffffff');
          this.events.push('gull');
        }
      } else {
        g.y -= 200 * dt; g.x += 60 * dt;
      }
      g.life -= dt;
    }
    this.gulls = this.gulls.filter((g) => g.life > 0 && g.y > -40);
  }

  // Power ups: run down active effects, spawn new ones, grab or remove old ones
  _powerups(dt) {
    const p = this.player;
    for (const type in this.active) this.active[type] = Math.max(0, this.active[type] - dt);

    this.powerupT -= dt;
    if (this.powerupT <= 0) {
      this.powerupT = rand(POWERUP.spawn[0], POWERUP.spawn[1]);
      this.spawnPowerup();
    }

    for (const u of this.powerups) {
      u.life -= dt;
      if (dist(p.x, p.y, u.x, u.y) < POWERUP.reach) {
        const t = POWERUP_TYPES[u.type];
        this.active[u.type] = t.time;   // grabbing the same one again restarts its timer
        u.life = 0;                     // used up, removed just below
        this._burst(u.x, u.y, t.color, 14);
        this._float(u.x, u.y - 24, t.text, t.color);
        this.events.push('pickup');
      }
    }
    this.powerups = this.powerups.filter((u) => u.life > 0);
  }

  // Order lifecycle: pick up, heat loss, expiry and delivery, plus new spawns
  _orders(dt) {
    const p = this.player;

    // pick up from a restaurant you are standing on
    RESTAURANTS.forEach((r, ri) => {
      if (this.carry.length < CARRY_CAP && this.waiting[ri].length &&
          dist(p.x, p.y, r.x, r.y) < 34) {
        const o = this.waiting[ri].shift();
        o.picked = true; o.heat = 1;
        this.carry.push(o);
        this._burst(r.x, r.y, o.col, 10);
        this._float(r.x, r.y - 28, '+ ' + o.dish, o.col);
        this.events.push('pickup');
      }
    });

    // waiting orders cool off the customer's patience and eventually expire
    for (const o of this.orders) {
      if (o.picked) continue;
      o.wait += dt;
      if (o.wait > this.diff.expire) {
        const q = this.waiting[o.ri];
        const k = q.indexOf(o); if (k >= 0) q.splice(k, 1);
        this.orders = this.orders.filter((x) => x !== o);
        this.patience = clamp(this.patience - 8, 0, this.patienceMax);
        this._float(RESTAURANTS[o.ri].x, RESTAURANTS[o.ri].y - 26, 'left ☹', '#ff5d78');
      }
    }

    // carried orders lose heat, and get delivered when you reach the drop off
    // (the insulated bag pauses the heat loss)
    if (this.active.bag <= 0) for (const o of this.carry) o.heat -= dt / this.diff.coldTime;
    for (let i = this.carry.length - 1; i >= 0; i--) {
      const o = this.carry[i];
      if (dist(p.x, p.y, o.dx, o.dy) < 30) {
        const fresh = o.heat > 0.25;
        this.comboT = 3.2;
        const points = Math.round(100 * this.combo * (fresh ? 1 : 0.4));
        this.score += points;
        if (fresh) {
          this.combo = Math.min(9, this.combo + 1);
          this.patience = clamp(this.patience + 2, 0, this.patienceMax);
        } else {
          this.combo = 1;
          this.patience = clamp(this.patience - 6, 0, this.patienceMax);
        }
        this._burst(o.dx, o.dy, fresh ? '#45dd84' : '#8da0b5', fresh ? 16 : 8);
        this._float(o.dx, o.dy - 24, '+' + points, fresh ? '#45dd84' : '#8da0b5');
        this._float(o.dx, o.dy + 14, pick(fresh ? HAPPY : COLD), fresh ? '#45dd84' : '#ff5d78');
        this.carry.splice(i, 1);
        this.orders = this.orders.filter((x) => x !== o);
        this.events.push(fresh ? 'deliver' : 'cold');
      }
    }

    // spawn new orders, faster as time goes on
    this.spawnT -= dt;
    const interval = Math.max(this.diff.spawnMin, this.diff.spawn - this.time * 0.02);
    if (this.spawnT <= 0 && this.orders.length < 9) {
      this.spawnT = interval;
      this.spawnOrder();
    }
  }

  // Particles, floating text, screen shake and the combo timer
  _effects(dt) {
    for (const p of this.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; p.life -= dt; }
    this.parts = this.parts.filter((p) => p.life > 0);
    for (const f of this.floats) { f.y -= 34 * dt; f.life -= dt; }
    this.floats = this.floats.filter((f) => f.life > 0);
    if (this.shake > 0) this.shake -= dt * 40;
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 1; }
  }

  _burst(x, y, col, n) {
    for (let i = 0; i < n; i++)
      this.parts.push({ x, y, vx: rand(-180, 180), vy: rand(-180, 180), life: rand(0.3, 0.7), col, sz: rand(2, 5) });
  }
  _float(x, y, text, col) { this.floats.push({ x, y, text, col, life: 1.1 }); }

  _end() { this.over = true; this.events.push('over'); }
}
