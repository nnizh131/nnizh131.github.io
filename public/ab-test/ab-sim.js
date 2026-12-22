// A/B/n test simulator: M variants vs one control, two-proportion z-test, Bonferroni.
(() => {
  // Seeded RNG (mulberry32) so a seed reproduces a run
  const rng = seed => () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const normal = r =>
    Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  // Gamma(k, 1) by Marsaglia-Tsang, then Beta(a, b) = X / (X + Y)
  const gamma = (r, k) => {
    if (k < 1) return gamma(r, k + 1) * Math.pow(r(), 1 / k);
    const d = k - 1 / 3,
      c = 1 / Math.sqrt(9 * d);
    for (;;) {
      let x, v;
      do {
        x = normal(r);
        v = 1 + c * x;
      } while (v <= 0);
      v = v * v * v;
      const u = r();
      if (Math.log(u) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v;
    }
  };
  const beta = (r, a, b) => {
    const x = gamma(r, a);
    return x / (x + gamma(r, b));
  };
  const binomial = (r, n, p) => {
    let k = 0;
    for (let i = 0; i < n; i++) if (r() < p) k++;
    return k;
  };
  // Standard normal CDF (Abramowitz-Stegun 7.1.26) and its inverse (bisection)
  const Phi = z => {
    const t = 1 / (1 + (0.3275911 * Math.abs(z)) / Math.SQRT2);
    const e =
      1 -
      t *
        (0.254829592 +
          t *
            (-0.284496736 +
              t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) *
        Math.exp((-z * z) / 2);
    return z >= 0 ? 0.5 * (1 + e) : 0.5 * (1 - e);
  };
  const PhiInv = q => {
    let lo = -10,
      hi = 10;
    for (let i = 0; i < 80; i++) {
      const m = (lo + hi) / 2;
      Phi(m) < q ? (lo = m) : (hi = m);
    }
    return (lo + hi) / 2;
  };

  // Beta(m*conc, (1-m)*conc) has mean m and standard deviation sd when conc = m(1-m)/sd^2 - 1
  const concentration = (m, sd) =>
    Math.min(1e7, Math.max(2, (m * (1 - m)) / (sd * sd) - 1));
  window.abSim = { rng, beta, binomial, Phi, concentration }; // shared with bandit-sim.js

  const root = document.getElementById("ab-sim");
  if (!root) return;
  const $ = id => root.querySelector(`[data-k="${id}"]`);

  const pct = (x, d = 1) => `${(100 * x).toFixed(d)}%`;
  const sgn = (x, d = 1) =>
    `${x >= 0 ? "+" : "−"}${(100 * Math.abs(x)).toFixed(d)}%`;

  function run() {
    const M = Math.max(1, Math.min(30, +$("M").value | 0));
    const n = Math.max(10, Math.min(200000, +$("n").value | 0));
    const alpha = +$("alpha").value,
      base = +$("base").value / 100,
      conc = concentration(base, +$("sd").value / 100),
      seed = +$("seed").value | 0;
    const r = rng(seed);

    // Environment: true rates p_i ~ Beta(base*conc, (1-base)*conc); data: K_i ~ Binomial(n, p_i)
    const p = Array.from({ length: M + 1 }, () =>
      beta(r, base * conc, (1 - base) * conc)
    );
    const K = p.map(pi => binomial(r, n, pi));
    const ph = K.map(k => k / n);

    const zs = PhiInv(1 - alpha / M);
    const rows = [];
    for (let i = 1; i <= M; i++) {
      const lift = ph[i] - ph[0];
      const pbar = (K[i] + K[0]) / (2 * n);
      const se0 = Math.sqrt((2 * pbar * (1 - pbar)) / n); // SE(T | H0), pooled
      const z = se0 > 0 ? lift / se0 : 0;
      const pv = 1 - Phi(z);
      const se = Math.sqrt(
        (ph[i] * (1 - ph[i])) / n + (ph[0] * (1 - ph[0])) / n
      ); // unpooled, for the interval
      rows.push({
        i,
        z,
        pv,
        rate: ph[i],
        up: lift / ph[0],
        lo: (lift - zs * se) / ph[0],
        hi: (lift + zs * se) / ph[0],
        tru: (p[i] - p[0]) / p[0],
        v: pv <= alpha / M ? "win" : lift + zs * se < 0 ? "worse" : "none",
      });
    }
    rows.sort((a, b) => b.up - a.up);
    draw(rows, ph[0], n, M, alpha);
  }

  function draw(rows, p0, n, M, alpha) {
    const C = { win: "#0aac23", worse: "#ec4647", none: "#9c9c9c" };
    const W = 720,
      rowH = 26,
      top = 30,
      left = 84,
      right = 250,
      H = top + rows.length * rowH + 34;
    const lim =
      Math.max(
        0.05,
        ...rows.map(d => Math.max(Math.abs(d.lo), Math.abs(d.hi)))
      ) * 1.1;
    const X = v => left + ((v + lim) / (2 * lim)) * (W - left - right);
    const ticks = [-1, -0.5, 0, 0.5, 1].map(f => f * lim);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Uplift of each variant vs control" style="font:12px var(--font-app, monospace);fill:currentColor">`;
    s += `<rect x="${X(-lim)}" y="${top - 8}" width="${X(0) - X(-lim)}" height="${rows.length * rowH + 8}" fill="#ec4647" opacity=".06"/>`;
    s += `<rect x="${X(0)}" y="${top - 8}" width="${X(lim) - X(0)}" height="${rows.length * rowH + 8}" fill="#0aac23" opacity=".06"/>`;
    s += `<text x="${X(-lim) + 4}" y="${top - 14}" opacity=".6">← worse</text><text x="${X(lim) - 4}" y="${top - 14}" text-anchor="end" opacity=".6">better →</text>`;
    s += `<text x="${W - right + 12}" y="${top - 14}" opacity=".6">rate · uplift · p-value</text>`;
    for (const t of ticks)
      s += `<text x="${X(t)}" y="${H - 8}" text-anchor="middle" opacity=".6">${sgn(t, 0)}</text>`;
    s += `<line x1="${X(0)}" x2="${X(0)}" y1="${top - 8}" y2="${top + rows.length * rowH}" stroke="currentColor" opacity=".5"/>`;
    rows.forEach((d, k) => {
      const y = top + k * rowH + rowH / 2,
        c = C[d.v];
      s += `<text x="${left - 10}" y="${y + 4}" text-anchor="end">Variant ${d.i}</text>`;
      s += `<line x1="${X(Math.max(-lim, d.lo))}" x2="${X(Math.min(lim, d.hi))}" y1="${y}" y2="${y}" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`;
      s += `<circle cx="${X(d.up)}" cy="${y}" r="5.5" fill="${c}" stroke="var(--background, #fff)" stroke-width="1.5"/>`;
      if (Math.abs(d.tru) <= lim)
        s += `<line x1="${X(d.tru)}" x2="${X(d.tru)}" y1="${y - 8}" y2="${y + 8}" stroke="currentColor" stroke-width="2"/>`;
      const pTxt = d.pv < 0.001 ? "<0.001" : d.pv.toFixed(3);
      s += `<text x="${W - right + 12}" y="${y + 4}" ${d.v === "win" ? 'font-weight="bold"' : ""}>${pct(p0, 2)}→${pct(d.rate, 2)} · ${sgn(d.up)} · ${pTxt}</text>`;
    });
    s += `</svg>`;
    const wins = rows.filter(d => d.v === "win");
    $("out").innerHTML = s;
    $("sum").innerHTML = wins.length
      ? `<b>${wins.length} of ${M}</b> variants beat the control: ${wins.map(d => `Variant ${d.i} (${sgn(d.up, 0)}, ${pct(p0, 2)} → ${pct(d.rate, 2)})`).join(", ")}.`
      : `<b>No variant</b> beats the control at α/M = ${(alpha / M).toFixed(4)}. Try a larger n or another seed.`;
    $("sum").innerHTML +=
      ` <span style="opacity:.7">Bar: ${pct(1 - (2 * alpha) / M, 1)} interval of the uplift · dot: measured · tick: true uplift.</span>`;
  }

  root.querySelector("form").addEventListener("submit", e => {
    e.preventDefault();
    run();
  });
  run();
})();
