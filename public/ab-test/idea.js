// The story in one picture: four pages, the same visitors, two ways to send them.
// Left: A/B/n test (equal split). Right: a UCB bandit, simulated visitor by visitor.
// Bars: visitors so far. Below: how the traffic was split over time. End: the page each method picks.
(() => {
  const PAGES = [
    ["Page A", 0.06],
    ["Page B", 0.04],
    ["Page C", 0.14],
    ["Page D", 0.08],
  ];
  const T = 1000,
    STEP = 40,
    FRAMES = 90,
    SLOW = 20,
    C = 0.3;
  const TYPICAL = 18,
    WRONG = 1977; // seeds of a typical run and of a run where the bandit picks a weaker page
  const p = PAGES.map(d => d[1]),
    k = p.length,
    best = p.indexOf(Math.max(...p));
  const Z = 2.128; // one-sided 5% / 3 tests (Bonferroni)

  const rng = seed => () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const top = x => x.indexOf(Math.max(...x));

  // For both methods: visitors per page after each visitor, and the picked page. For the bandit also the page shown.
  function simulate(seed) {
    const r = rng(seed),
      r2 = rng(seed + 1e6),
      zero = Array(k).fill(0);
    const N = [...zero],
      Q = [...zero],
      K = [...zero];
    const test = { N: [zero] },
      bandit = { N: [zero], shown: [-1] };
    for (let t = 0; t < T; t++) {
      const a =
        t < k
          ? t
          : top(Q.map((q, i) => q + C * Math.sqrt(Math.log(t + 1) / N[i])));
      N[a]++;
      Q[a] += ((r() < p[a] ? 1 : 0) - Q[a]) / N[a];
      bandit.N.push([...N]);
      bandit.shown.push(a);
      const even = [...test.N[t]];
      even[t % k]++;
      test.N.push(even);
      if (r2() < p[t % k]) K[t % k]++;
    }
    // The test picks the best page that is significantly better than page A, today's page
    const n = T / k,
      z = K.map(x => {
        const m = (x + K[0]) / (2 * n);
        return (x - K[0]) / n / Math.sqrt((2 * m * (1 - m)) / n || 1);
      });
    test.pick = z[top(K)] >= Z ? top(K) : 0;
    bandit.pick = top(Q);
    return { test, bandit };
  }

  const color = i => `var(--page-${i === best ? "best" : "abcd"[i]})`;
  const W = 330,
    H = 128,
    L = 30,
    B = 100,
    END = 246; // history chart: learning up to END, then the picked page
  const X = t => L + (t / T) * (END - L),
    Y = v => B - v * (B - 6);

  // Stacked share of visitors per page, in steps of STEP visitors, best page at the bottom
  function history(N, id) {
    const order = [best, ...PAGES.map((_, i) => i).filter(i => i !== best)];
    const at = [];
    for (let t = STEP; t <= T; t += STEP)
      at.push(N[t].map((v, i) => (v - N[t - STEP][i]) / STEP));
    const ts = [0, ...at.map((_, i) => (i + 0.5) * STEP), T],
      rows = [at[0], ...at, at.at(-1)];
    let floor = rows.map(() => 0),
      s = "";
    for (const i of order) {
      const ceil = floor.map((v, j) => v + rows[j][i]);
      const pts = ceil
        .map((v, j) => [X(ts[j]), Y(v)])
        .concat(floor.map((v, j) => [X(ts[j]), Y(v)]).reverse());
      s += `<polygon points="${pts.map(q => q.map(v => v.toFixed(1)).join()).join(" ")}" style="fill:${color(i)};stroke:var(--background);stroke-width:1"/>`;
      floor = ceil;
    }
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" aria-hidden="true" style="display:block;margin-top:.9rem;font:12px var(--font-app, monospace);fill:currentColor">
      <clipPath id="clip-${id}"><rect data-clip x="0" y="0" width="${W}" height="${H}"/></clipPath>
      <text transform="translate(11 ${(B + 6) / 2}) rotate(-90)" text-anchor="middle" opacity=".7">visitors (%)</text>
      <g clip-path="url(#clip-${id})">${s}</g>
      <rect data-pick x="${END + 6}" y="6" width="${W - END - 6}" height="${B - 6}"/>
      <path d="M${L} 6V${B}H${END}M${END + 6} ${B}H${W}" fill="none" stroke="currentColor" opacity=".4"/>
      <text x="${(L + END) / 2}" y="${B + 18}" text-anchor="middle" opacity=".7">learning →</text>
      <text x="${(END + 6 + W) / 2}" y="${B + 18}" text-anchor="middle" opacity=".7">deployed</text></svg>`;
  }

  const panel = (
    id,
    title,
    sub
  ) => `<div data-p="${id}" style="flex:1 1 17rem;min-width:0">
    <div style="font-weight:600">${title}</div><div style="font-size:.8rem;opacity:.75;margin-bottom:.6rem">${sub}</div>
    ${PAGES.map(
      (
        [name],
        i
      ) => `<div style="display:flex;align-items:center;gap:.5rem;margin:.4rem 0;font-size:.85rem">
      <span data-live style="flex:0 0 .7rem;height:.7rem;border-radius:50%;border:1.5px solid var(--accent)"></span>
      <span style="flex:0 0 4.2rem${i === best ? ";font-weight:600" : ""}">${name}${i === best ? " ★" : ""}</span>
      <span style="flex:1;height:1rem;position:relative"><span data-bar style="position:absolute;inset:0 auto 0 0;width:0;border-radius:0 3px 3px 0;background:${color(i)}"></span></span>
      <span data-n style="flex:0 0 2rem;text-align:right;font-variant-numeric:tabular-nums">0</span></div>`
    ).join("")}
    <div data-history></div><div data-result style="font-size:.85rem;font-weight:600;min-height:1.5em;margin-top:.3rem"></div></div>`;

  function init() {
    const root = document.getElementById("ab-idea");
    if (!root || root.dataset.ready) return;
    root.dataset.ready = "1";
    const button = (id, text) =>
      `<button type="button" data-b="${id}" class="border border-accent px-3 py-1 text-accent">${text}</button>`;
    root.innerHTML = `<style>
      #ab-idea{--page-best:#008f72;--page-a:#55657b;--page-b:#7b8a9e;--page-d:#a0acbb}
      [data-theme="dark"] #ab-idea{--page-best:#1fc9a4;--page-a:#a9b5c5;--page-b:#8492a6;--page-d:#64748b}</style>
      <div role="img" aria-label="Animation. 1,000 visitors are sent to four pages. The A/B/n test runs all four pages at the same time and sends 250 visitors to each. The bandit runs one page at a time and usually moves most visitors to page C, the best page, while it is still learning. At the end each method deploys the page it picked." style="display:flex;flex-wrap:wrap;gap:1.75rem 2.5rem">
      ${panel("test", "A/B/n test", "All pages run at the same time")}${panel("bandit", "Bandit", "One page runs at a time")}</div>
      <div style="display:flex;flex-wrap:wrap;align-items:center;gap:.6rem;margin-top:1.1rem;font-size:.85rem">${button("replay", "Replay")}${button("wrong", "Show a run that goes wrong")}<span data-t style="opacity:.75;font-variant-numeric:tabular-nums"></span></div>
      <div style="font-size:.8rem;opacity:.75;margin-top:.6rem"><span style="display:inline-block;width:.7rem;height:.7rem;border-radius:50%;background:var(--accent);vertical-align:-1px"></span> running right now &nbsp;·&nbsp; ★ the best page</div>`;
    const label = root.querySelector("[data-t]"),
      methods = ["test", "bandit"];
    const el = Object.fromEntries(
      methods.map(m => [m, root.querySelector(`[data-p="${m}"]`)])
    );
    let run,
      id = 0;

    function load(seed) {
      run = simulate(seed);
      for (const m of methods)
        el[m].querySelector("[data-history]").innerHTML = history(run[m].N, m);
    }
    function draw(t) {
      for (const m of methods) {
        const N = run[m].N[m === "test" ? t - (t % k) : t],
          pick = run[m].pick,
          done = t === T; // the test adds one visitor to every page at once
        el[m].querySelectorAll("[data-bar]").forEach((b, i) => {
          b.style.width = `${(100 * N[i]) / T}%`;
        });
        el[m].querySelectorAll("[data-n]").forEach((b, i) => {
          b.textContent = N[i].toLocaleString("en");
        });
        el[m].querySelectorAll("[data-live]").forEach((b, i) => {
          b.style.background =
            m === "test" || run.bandit.shown[t] === i
              ? "var(--accent)"
              : "transparent";
        });
        el[m].querySelector("[data-clip]").setAttribute("width", X(t));
        el[m].querySelector("[data-pick]").style.fill = done
          ? color(pick)
          : "transparent";
        el[m].querySelector("[data-result]").textContent = done
          ? `Picks ${PAGES[pick][0]} ${pick === best ? "★" : "✗ not the best"}`
          : "";
      }
      label.textContent = `${t.toLocaleString("en")} of ${T.toLocaleString("en")} visitors`;
    }
    // The first visitors arrive one by one, slowly; then it speeds up
    function play() {
      clearTimeout(id);
      if (matchMedia("(prefers-reduced-motion: reduce)").matches)
        return draw(T);
      let f = 0;
      const next = () => {
        if (!root.isConnected) return;
        f++;
        const t =
          f <= SLOW
            ? f
            : SLOW + Math.round((T - SLOW) * ((f - SLOW) / FRAMES) ** 2.2);
        draw(t);
        if (t < T) id = setTimeout(next, f < SLOW ? 260 : 70);
      };
      next();
    }
    load(TYPICAL);
    draw(T); // the finished picture, until it scrolls into view
    root.querySelectorAll("[data-b]").forEach(b =>
      b.addEventListener("click", () => {
        load(b.dataset.b === "wrong" ? WRONG : Math.floor(Math.random() * 1e6));
        play();
      })
    );
    const seen = new IntersectionObserver(
      e => {
        if (e.some(x => x.isIntersecting)) {
          seen.disconnect();
          play();
        }
      },
      { threshold: 0.5 }
    );
    seen.observe(root);
  }
  init();
  document.addEventListener("astro:page-load", init);
})();
