---
title: "A/B/n Testing: Which Variant Really Beats the Control?"
author: Nika Nizharadze
pubDatetime: 2026-12-18T12:00:00Z
featured: false
draft: false
tags:
  - statistics
  - ab-testing
  - reinforcement-learning
description: "A two-proportion z-test with a Bonferroni correction for M variants against one control, with a simulator you can rerun in the browser."
---

Each visitor converts or not, $X \sim \text{Bernoulli}(p_i)$, so arm $i$ with $n$ visitors and $K_i$ conversions estimates its rate as $\hat p_i = K_i/n$, with $\operatorname{Var}(\hat p_i) = p_i(1-p_i)/n$. Each of the $M$ variants is tested against the control (arm 0): $H_0^{(i)}: p_i = p_0$ against $H_1^{(i)}: p_i > p_0$. Under $H_0$ both arms share one rate, estimated from both as $\bar p = (K_i + K_0)/2n$, and the variances of the two independent arms add:

$$
z_i = \frac{\hat p_i - \hat p_0}{\sqrt{\bar p(1-\bar p)\,\frac{2}{n}}}, \qquad
\text{p-value}_i = 1 - \Phi(z_i), \qquad
\text{reject } H_0^{(i)} \text{ if } \text{p-value}_i \le \frac{\alpha}{M}.
$$

Dividing $\alpha$ by $M$ (Bonferroni) keeps the chance of *any* false winner below $\alpha$ across all $M$ tests. Below, true rates are drawn from a Beta distribution around the base rate, so you can see each true uplift (the tick) next to what the test measured. Change the settings and rerun. With small $n$, nothing wins even when a variant is truly better: a +20% uplift on a 3.5% rate is only 0.7 percentage points, and it takes tens of thousands of visitors per arm to separate that from noise.

<div id="ab-sim" class="not-prose" style="margin:1.5rem 0">
<form style="display:flex;flex-wrap:wrap;gap:.5rem 1rem;align-items:end;font-size:.85rem">
<label>Variants M<br><input data-k="M" type="number" value="10" min="1" max="30" style="width:5rem" class="border px-1"></label>
<label>Visitors per arm n<br><input data-k="n" type="number" value="20000" min="10" max="200000" step="1000" style="width:7rem" class="border px-1"></label>
<label>Significance α<br><input data-k="alpha" type="number" value="0.05" min="0.001" max="0.5" step="0.01" style="width:5rem" class="border px-1"></label>
<label>Base rate %<br><input data-k="base" type="number" value="3.5" min="0.1" max="50" step="0.1" style="width:5rem" class="border px-1"></label>
<label>Beta a+b (higher = closer variants)<br><input data-k="conc" type="number" value="1000" min="10" max="100000" step="100" style="width:7rem" class="border px-1"></label>
<label>Seed<br><input data-k="seed" type="number" value="7" style="width:5rem" class="border px-1"></label>
<button type="submit" class="border border-accent px-3 py-1 text-accent">Rerun</button>
</form>
<div data-k="out" style="margin-top:1rem"></div>
<p data-k="sum" style="font-size:.85rem;margin-top:.5rem"></p>
</div>
<script src="/ab-test/ab-sim.js" defer></script>
