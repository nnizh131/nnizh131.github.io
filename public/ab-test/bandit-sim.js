// The experiment: A/B/n test vs ε-greedy, UCB and gradient bandits, repeated many times in the browser.
// Every method learns for (M + 1) * n visitors, then deploys one page for as many again.
// Every run draws new true rates, shared by all methods.
// Uses the helpers from ab-sim.js, so the same settings and seed give the same true rates and the same test.
(() => {
  const { rng, beta, binomial, Phi, concentration } = window.abSim;
  const COLORS = {
    UCB: "#00b894",
    Gradient: "#8a6ce8",
    "ε-greedy": "#f47230",
    "A/B/n": "#257de0",
  };
  const POINTS = 100; // points per curve while learning

  // One bandit, visitor by visitor. Returns visitors per page, expected conversions lost over time, and its pick.
  function bandit(method, param, p, steps, r) {
    const k = p.length,
      best = Math.max(...p);
    const N = new Float64Array(k),
      Q = new Float64Array(k),
      H = new Float64Array(k),
      pi = new Float64Array(k);
    const curve = [0];
    let lost = 0,
      avg = 0,
      next = 1;
    const argmax = score => {
      // ties broken at random
      let a = 0,
        top = -Infinity,
        ties = 0;
      for (let i = 0; i < k; i++) {
        const v = score(i);
        if (v > top) {
          top = v;
          a = i;
          ties = 1;
        } else if (v === top && r() * ++ties < 1) a = i;
      }
      return a;
    };
    for (let t = 0; t < steps; t++) {
      let a;
      if (method === "eps")
        a = r() < param ? Math.floor(r() * k) : argmax(i => Q[i]);
      else if (method === "ucb") {
        const l = Math.log(t + 1);
        a = t < k ? t : argmax(i => Q[i] + param * Math.sqrt(l / N[i]));
      } else {
        // gradient: sample from softmax(H)
        let top = -Infinity,
          sum = 0;
        for (let i = 0; i < k; i++) if (H[i] > top) top = H[i];
        for (let i = 0; i < k; i++) sum += pi[i] = Math.exp(H[i] - top);
        let u = r() * sum;
        for (a = 0; a < k - 1 && (u -= pi[a]) > 0; a++);
        for (let i = 0; i < k; i++) pi[i] /= sum;
      }
      const x = r() < p[a] ? 1 : 0;
      N[a]++;
      Q[a] += (x - Q[a]) / N[a];
      if (method === "gradient") {
        const step = param * (x - avg);
        for (let i = 0; i < k; i++) H[i] -= step * pi[i];
        H[a] += step;
        avg += (x - avg) / (t + 1);
      }
      lost += best - p[a];
      if (t + 1 >= (next * steps) / POINTS) {
        curve.push(lost);
        next++;
      }
    }
    return {
      N,
      curve,
      pick: argmax(i => (method === "gradient" ? H[i] : Q[i])),
    };
  }

  // The A/B/n test: equal traffic, then the best significant variant, else the control
  function abTest(p, n, alpha, r) {
    const M = p.length - 1,
      best = Math.max(...p);
    const K = p.map(pi => binomial(r, n, pi));
    let pick = 0;
    for (let i = 1; i <= M; i++) {
      const pbar = (K[i] + K[0]) / (2 * n),
        se = Math.sqrt((2 * pbar * (1 - pbar)) / n);
      const pv = se > 0 ? 1 - Phi((K[i] - K[0]) / n / se) : 1;
      if (pv <= alpha / M && (pick === 0 || K[i] > K[pick])) pick = i;
    }
    const total = p.reduce((s, pi) => s + (best - pi) * n, 0);
    return {
      N: p.map(() => n),
      curve: Array.from({ length: POINTS + 1 }, (_, i) => (total * i) / POINTS),
      pick,
    };
  }

  function simulate({ M, n, alpha, base, conc, eps, c, step, seed }) {
    const r = rng(seed),
      k = M + 1,
      steps = k * n;
    const p = Array.from({ length: k }, () =>
      beta(r, base * conc, (1 - base) * conc)
    );
    const best = Math.max(...p),
      ideal = 2 * steps * best;
    const results = [
      { name: "A/B/n", ...abTest(p, n, alpha, r) },
      { name: "ε-greedy", ...bandit("eps", eps, p, steps, rng(seed + 1e6)) },
      { name: "UCB", ...bandit("ucb", c, p, steps, rng(seed + 2e6)) },
      {
        name: "Gradient",
        ...bandit("gradient", step, p, steps, rng(seed + 3e6)),
      },
    ];
    for (const d of results) {
      const learned = d.curve.at(-1);
      d.curve = d.curve.map(v => (100 * v) / ideal);
      d.learned = (100 * learned) / ideal;
      d.total = (100 * (learned + (best - p[d.pick]) * steps)) / ideal;
      d.share = Array.from(d.N, v => v / steps);
      d.deployed = (100 * (best - p[d.pick]) * steps) / ideal;
    }
    return { p, best: p.indexOf(best), steps, results };
  }
  window.abSim.simulate = simulate;

  // The site swaps pages without a full reload, so start again whenever the post appears
  function init() {
    const root = document.getElementById("bandit-sim");
    if (!root || root.dataset.ready) return;
    root.dataset.ready = "1";
    const $ = id => root.querySelector(`[data-k="${id}"]`);
    const num = (id, lo, hi) => {
      const v = +$(id).value;
      return Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
    };
    const mean = x => x.reduce((a, b) => a + b, 0) / x.length;
    const ci = x => {
      const m = mean(x);
      return x.length > 1
        ? 1.96 *
            Math.sqrt(
              x.reduce((a, b) => a + (b - m) ** 2, 0) /
                (x.length - 1) /
                x.length
            )
        : 0;
    };
    const pct = (v, d = 1) => `${v.toFixed(d)}%`;
    const niceStep = max =>
      [0.1, 0.2, 0.5, 1, 2, 5, 10, 20].find(v => max / v <= 6) || 50;
    const visitors = v =>
      v >= 10000 ? `${+(v / 1000).toFixed(1)}k` : `${Math.round(v)}`;

    const W = 720,
      H = 330,
      left = 64,
      right = W - 90,
      top = 28,
      bottom = H - 40;
    const open = label =>
      `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${label}" style="font:12px var(--font-app, monospace);fill:currentColor;margin-bottom:1rem">`;
    const yLabel = `<text transform="translate(12 ${(top + bottom) / 2}) rotate(-90)" text-anchor="middle" opacity=".6">sign-ups lost (%)</text>`;
    const yScale = max => v => bottom - (v / max) * (bottom - top);
    const grid = (Y, max, x2) => {
      const step = niceStep(max);
      let s = "";
      for (let i = 0; i * step <= max; i++) {
        const y = Y(i * step);
        s += `<line x1="${left}" x2="${x2}" y1="${y}" y2="${y}" stroke="currentColor" opacity="${i ? 0.12 : 0.5}"/><text x="${left - 8}" y="${y + 4}" text-anchor="end" opacity=".6">${+(i * step).toFixed(1)}%</text>`;
      }
      return s;
    };

    // Loss over time: line = mean over the runs, band = 95% interval of the mean
    function drawCurves(data, steps, runs) {
      const T = 2 * steps,
        max =
          Math.max(...data.map(d => d.mean.at(-1) + d.ci.at(-1))) * 1.08 || 1;
      const X = t => left + (t / T) * (right - left),
        Y = yScale(max);
      const line = f =>
        data[0].t.map((t, i) => `${X(t).toFixed(1)},${f(i).toFixed(1)}`);
      let s =
        open("Sign-ups lost over time for each method") +
        yLabel +
        grid(Y, max, right);
      s += `<text x="${left}" y="12" opacity=".6">line: mean of ${runs} runs, band: 95% interval</text>`;
      for (const f of [0, 0.25, 0.5, 0.75, 1])
        s += `<text x="${X(f * T)}" y="${bottom + 18}" text-anchor="middle" opacity=".6">${visitors(f * T)}</text>`;
      s += `<text x="${(left + right) / 2}" y="${bottom + 35}" text-anchor="middle" opacity=".6">visitors</text>`;
      s += `<line x1="${X(steps)}" x2="${X(steps)}" y1="${top}" y2="${bottom}" stroke="currentColor" stroke-dasharray="2 3" opacity=".6"/>`;
      s += `<text x="${X(steps) + 8}" y="${(top + bottom) / 2}" opacity=".6">learning ends,</text><text x="${X(steps) + 8}" y="${(top + bottom) / 2 + 15}" opacity=".6">one page is deployed</text>`;
      let labelY = Infinity; // data is sorted from least to most lost, so labels stack upwards
      for (const d of data) {
        const band = line(i => Y(d.mean[i] + d.ci[i])).concat(
          line(i => Y(Math.max(0, d.mean[i] - d.ci[i]))).reverse()
        );
        labelY = Math.min(Y(d.mean.at(-1)) + 4, labelY - 14);
        s += `<polygon points="${band.join(" ")}" fill="${COLORS[d.name]}" opacity=".2"/><polyline points="${line(i => Y(d.mean[i])).join(" ")}" fill="none" stroke="${COLORS[d.name]}" stroke-width="2"/>`;
        s += `<text x="${right + 8}" y="${labelY}">${d.name}</text>`;
      }
      return s + `</svg>`;
    }

    // Final loss: dot = one run, bar = mean with 95% interval
    function drawRuns(data) {
      const max = Math.max(...data.flatMap(d => d.total)) * 1.05 || 1,
        Y = yScale(max),
        slot = (W - left) / data.length;
      let s =
        open("Final sign-ups lost in each run, by method") +
        yLabel +
        grid(Y, max, W);
      s += `<text x="${left}" y="12" opacity=".6">dot: total lost in one run, bar: mean and 95% interval</text>`;
      data.forEach((d, k) => {
        const cx = left + slot * (k + 0.32),
          m = d.mean.at(-1),
          c = d.ci.at(-1),
          lo = Y(Math.max(0, m - c)),
          hi = Y(m + c);
        d.total.forEach((v, i) => {
          s += `<circle cx="${(cx + (((i * 0.618034) % 1) - 0.5) * 60).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="3" fill="${COLORS[d.name]}" opacity=".45"><title>${d.name}, run ${i + 1}: ${pct(v)} lost</title></circle>`;
        });
        s += `<path d="M${cx} ${lo}V${hi}M${cx - 9} ${lo}h18M${cx - 9} ${hi}h18" stroke="currentColor" stroke-width="2" fill="none"/><circle cx="${cx}" cy="${Y(m)}" r="4" stroke="var(--background, #fff)" stroke-width="1.5"/>`;
        s += `<text x="${cx + 38}" y="${Y(m) + 4}">${pct(m)} ± ${c.toFixed(1)}</text><text x="${cx}" y="${bottom + 20}" text-anchor="middle">${d.name}</text>`;
      });
      return s + `</svg>`;
    }

    function drawTable(data) {
      const cell =
        'style="padding:.4rem .6rem;text-align:left;white-space:nowrap" class="border"';
      const head = [
        "Method",
        "Total lost",
        "While learning",
        "After deploying",
        "Worst run",
        "Visitors on best page*",
        "Deploys best page",
      ];
      const rows = data.map(d => [
        `<span style="display:inline-block;width:.7em;height:.7em;border-radius:50%;background:${COLORS[d.name]};margin-right:.5em"></span>${d.name}`,
        `<b>${pct(d.mean.at(-1))}</b> ± ${d.ci.at(-1).toFixed(1)}`,
        pct(mean(d.learned)),
        pct(mean(d.deployed)),
        pct(Math.max(...d.total)),
        pct(100 * mean(d.bestShare), 0),
        pct(100 * mean(d.hit), 0),
      ]);
      return (
        `<div style="overflow-x:auto"><table style="font-size:.8rem;border-collapse:collapse;width:100%"><thead><tr>${head.map(h => `<th ${cell.replace("nowrap", "normal")}>${h}</th>`).join("")}</tr></thead><tbody>` +
        rows
          .map(r => `<tr>${r.map(c => `<td ${cell}>${c}</td>`).join("")}</tr>`)
          .join("") +
        `</tbody></table></div><p style="font-size:.8rem;opacity:.7;margin:.4rem 0 0">* while learning</p>`
      );
    }

    // The conclusions, worded from this experiment's numbers
    function describe(data, ab, runs) {
      const by = Object.fromEntries(data.map(d => [d.name, d]));
      const test = by["A/B/n"],
        bandits = data.filter(d => d !== test);
      const diff = (a, b) => {
        const x = a.total.map((v, i) => v - b.total[i]);
        return { m: mean(x), c: ci(x) };
      }; // paired: same pages
      const better = bandits.filter(d => {
        const x = diff(test, d);
        return x.m > x.c;
      });
      const names = l =>
        l
          .map(d => d.name)
          .join(", ")
          .replace(/, ([^,]*)$/, " and $1");
      let s =
        better.length === 3
          ? "Every bandit lost clearly less than the test on average. "
          : better.length
            ? `On average, ${names(better)} lost clearly less than the test. `
            : "No bandit clearly beat the test here. ";
      const gap = diff(bandits[1], bandits[0]);
      s +=
        gap.m > gap.c
          ? `The best bandit was ${bandits[0].name}. `
          : `The difference between the two best bandits, ${names(bandits.slice(0, 2))}, is too small to call. `;
      s += `The test deployed the best page in ${Math.round(100 * mean(test.hit))}% of the runs. In ${Math.round((100 * ab.kept) / runs)}%, it kept the current page even though a new one was better. `;
      const worst = bandits.reduce((a, b) =>
        Math.max(...b.total) > Math.max(...a.total) ? b : a
      );
      if (Math.max(...worst.total) > Math.max(...test.total))
        s += `Bandits are not safe in every run, though: the worst ${worst.name} run lost ${pct(Math.max(...worst.total))}, more than the worst test (${pct(Math.max(...test.total))}).`;
      return s;
    }

    let job = 0; // a new click cancels the experiment that is still running
    async function run() {
      const mine = ++job,
        base = num("base", 0.1, 50) / 100,
        runs = Math.round(num("runs", 2, 300)),
        seed = Math.round(num("seed", 0, 999999));
      const o = {
        M: Math.round(num("M", 1, 20)),
        n: Math.round(num("n", 10, 50000)),
        alpha: num("alpha", 0.001, 0.5),
        base,
        conc: concentration(base, num("sd", 0, 20) / 100),
        eps: num("eps", 0, 1),
        c: num("c", 0, 5),
        step: num("step", 0, 5),
      };
      const all = {},
        ab = { kept: 0 };
      let steps = 0,
        last = performance.now();
      $("out").style.opacity = ".4";
      for (let i = 0; i < runs; i++) {
        const res = simulate({ ...o, seed: seed * 1000 + i });
        steps = res.steps;
        for (const d of res.results) {
          const a = (all[d.name] ??= {
            name: d.name,
            curves: [],
            total: [],
            learned: [],
            deployed: [],
            bestShare: [],
            hit: [],
          });
          a.curves.push(d.curve.concat(d.total));
          a.total.push(d.total);
          a.learned.push(d.learned);
          a.deployed.push(d.deployed);
          a.bestShare.push(d.share[res.best]);
          a.hit.push(d.pick === res.best ? 1 : 0);
          if (d.name === "A/B/n" && d.pick === 0 && res.best !== 0) ab.kept++;
        }
        if (performance.now() - last > 40) {
          // let the page breathe
          $("status").textContent = `Running ${i + 1} of ${runs}…`;
          await new Promise(r => setTimeout(r));
          if (mine !== job) return;
          last = performance.now();
        }
      }
      const data = Object.values(all)
        .map(d => {
          const points = d.curves[0].map((_, i) => d.curves.map(c => c[i]));
          const len = d.curves[0].length - 1;
          return {
            ...d,
            t: points.map((_, i) =>
              i < len ? (i / (len - 1)) * steps : 2 * steps
            ),
            mean: points.map(mean),
            ci: points.map(ci),
          };
        })
        .sort((a, b) => a.mean.at(-1) - b.mean.at(-1));
      $("status").textContent =
        `${runs} runs of ${(2 * steps).toLocaleString("en")} visitors each: ${steps.toLocaleString("en")} to learn from, then ${steps.toLocaleString("en")} on the deployed page.`;
      $("out").innerHTML =
        drawCurves(data, steps, runs) + drawRuns(data) + drawTable(data);
      $("out").style.opacity = "1";
      $("sum").textContent = describe(data, ab, runs);
    }

    root.querySelector("form").addEventListener("submit", e => {
      e.preventDefault();
      run();
    });
    $("new").addEventListener("click", () => {
      $("seed").value = Math.floor(Math.random() * 1000);
      run();
    });
    run();
  }
  init();
  document.addEventListener("astro:page-load", init);
})();
