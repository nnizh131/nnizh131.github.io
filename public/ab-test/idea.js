// The idea in one picture: four pages, the same number of visitors, two ways to send them.
// Left: A/B/n test (equal split). Right: a UCB bandit, simulated visitor by visitor.
(() => {
  const PAGES = [
    ["Page A", 0.06],
    ["Page B", 0.04],
    ["Page C", 0.14],
    ["Page D", 0.08],
  ];
  const T = 1000,
    FRAMES = 90,
    SLOW = 20,
    C = 0.3,
    FIRST_SEED = 18; // a typical run
  const p = PAGES.map(d => d[1]),
    k = p.length,
    best = p.indexOf(Math.max(...p));

  const rng = seed => () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // Visitors per page after each visitor, for both methods, and the page the bandit is showing
  function simulate(seed) {
    const r = rng(seed),
      N = Array(k).fill(0),
      Q = Array(k).fill(0),
      test = [Array(k).fill(0)],
      bandit = [Array(k).fill(0)],
      shown = [-1];
    for (let t = 0; t < T; t++) {
      let a = t;
      if (t >= k) {
        const score = Q.map(
          (q, i) => q + C * Math.sqrt(Math.log(t + 1) / N[i])
        );
        a = score.indexOf(Math.max(...score));
      }
      N[a]++;
      Q[a] += ((r() < p[a] ? 1 : 0) - Q[a]) / N[a];
      bandit.push([...N]);
      shown.push(a);
      const even = [...test[t]];
      even[t % k]++;
      test.push(even);
    }
    return { test, bandit, shown };
  }

  const panel = (
    id,
    title,
    sub
  ) => `<div data-p="${id}" style="flex:1 1 17rem;min-width:0">
    <div style="font-weight:700">${title}</div><div style="font-size:.8rem;opacity:.7;margin-bottom:.6rem">${sub}</div>
    ${PAGES.map(
      (
        [name],
        i
      ) => `<div style="display:flex;align-items:center;gap:.5rem;margin:.35rem 0;font-size:.85rem">
      <span data-live style="flex:0 0 .7rem;height:.7rem;border-radius:50%;border:1.5px solid var(--accent)"></span>
      <span style="flex:0 0 4.2rem${i === best ? ";font-weight:700" : ""}">${name}${i === best ? " ★" : ""}</span>
      <span style="flex:1;height:1.4rem;position:relative"><span data-bar style="position:absolute;inset:0 auto 0 0;width:0;border-radius:0 4px 4px 0;background:${i === best ? "#00b894" : "currentColor"};opacity:${i === best ? 1 : 0.28}"></span></span>
      <span data-n style="flex:0 0 2.8rem;text-align:right;font-variant-numeric:tabular-nums">0</span></div>`
    ).join("")}</div>`;

  function init() {
    const root = document.getElementById("ab-idea");
    if (!root || root.dataset.ready) return;
    root.dataset.ready = "1";
    root.innerHTML = `<div role="img" aria-label="Animation. 1,000 visitors are sent to four pages. The A/B/n test runs all four pages at the same time and sends 250 visitors to each. The bandit runs one page at a time and soon sends most of them to page C, the best page." style="display:flex;flex-wrap:wrap;gap:1.5rem 2.5rem">
      ${panel("test", "A/B/n test", "All pages run at the same time")}${panel("bandit", "Bandit", "One page runs at a time")}</div>
      <div style="display:flex;align-items:center;gap:1rem;margin-top:1rem;font-size:.85rem"><button type="button" class="border border-accent px-3 py-1 text-accent">Replay</button><span data-t style="opacity:.7;font-variant-numeric:tabular-nums"></span></div>
      <div style="font-size:.8rem;opacity:.7;margin-top:.6rem"><span style="display:inline-block;width:.7rem;height:.7rem;border-radius:50%;background:var(--accent);vertical-align:-1px"></span> = running right now &nbsp;·&nbsp; ★ = the best page &nbsp;·&nbsp; bar = visitors so far</div>`;
    const button = root.querySelector("button"),
      label = root.querySelector("[data-t]");
    let run = simulate(FIRST_SEED),
      id = 0;

    function draw(t) {
      for (const m of ["test", "bandit"]) {
        const el = root.querySelector(`[data-p="${m}"]`),
          N = run[m][m === "test" ? t - (t % k) : t]; // the test adds one visitor to every page at once
        el.querySelectorAll("[data-bar]").forEach((b, i) => {
          b.style.width = `${(100 * N[i]) / T}%`;
        });
        el.querySelectorAll("[data-n]").forEach((b, i) => {
          b.textContent = N[i].toLocaleString("en");
        });
        el.querySelectorAll("[data-live]").forEach((b, i) => {
          b.style.background =
            m === "test" || run.shown[t] === i
              ? "var(--accent)"
              : "transparent";
        });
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
    draw(T); // the finished picture, until it scrolls into view
    button.addEventListener("click", () => {
      run = simulate(Math.floor(Math.random() * 1e9));
      play();
    });
    const seen = new IntersectionObserver(
      e => {
        if (e.some(x => x.isIntersecting)) {
          seen.disconnect();
          play();
        }
      },
      { threshold: 0.6 }
    );
    seen.observe(root);
  }
  init();
  document.addEventListener("astro:page-load", init);
})();
