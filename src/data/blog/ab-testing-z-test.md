---
title: "A/B/n Testing: Which Variant Really Beats the Control?"
author: Nika Nizharadze
pubDatetime: 2026-12-18T12:00:00Z
modDatetime: 2026-12-22T12:00:00Z
featured: false
draft: false
tags:
  - statistics
  - ab-testing
  - reinforcement-learning
  - bandits
description: "How to find the best of several pages without losing too many sign-ups on the way: A/B/n testing vs bandits, with an experiment you can rerun in the browser."
---

You are going out for dinner. Do you go back to your favourite restaurant, or try a new one that might be better, or worse? Only go back, and you may never find a better place. Only try new ones, and you sit through a lot of bad dinners.

Companies face the same choice (explore vs exploit [1, 2]). Say you have a landing page and three new designs. Each visitor sees one page and signs up or doesn't. You want to find the best page, but every visitor who sees a weaker one is a sign-up you might have lost.

## Two ways to choose

Both methods show each visitor one page. They differ in how they choose it.

**An A/B/n test** fixes the split before it starts. Here, every page gets the same share. No choice depends on an earlier result, so all pages can run side by side. It spends visitors to learn about every page, and picks a winner at the end.

**A bandit** changes the split as results come in. It shows one page at a time and uses the results it has seen so far to choose the next one. It tries to earn sign-ups while it is still learning.

Here are both with the same 1,000 visitors. Page C is the best (★), but neither method knows that at the start.

<div id="ab-idea" class="not-prose border" style="margin:1.5rem 0;padding:1.25rem;color:var(--foreground)"></div>
<script src="/ab-test/idea.js" defer></script>

The test runs all four pages side by side until the end, weak ones included. The bandit runs one page at a time, notices that page C does well and keeps going back to it.

Both can deploy a weaker page. In this example, the bandit does so in about 1 of 130 runs and the test in about 1 of 5, usually by keeping page A, today's page, because 250 visitors per page are not enough to be sure. These numbers belong to this example only: its pages are far apart on purpose. The experiment below uses pages that are harder to tell apart.

## The A/B/n test

With $M$ new designs and one current page (page 0), we run $M$ separate tests. Each one asks: does this change beat what we show today? The null hypothesis $H_0$ says the new page is the same or worse, and the alternative $H_1$ says it is better. $p_i$ is the true sign-up rate of page $i$.

<div role="img" aria-label="Table of the M tests. For test i, the null hypothesis is p_i ≤ p_0 and the alternative is p_i > p_0." style="width:100%;max-width:32rem;aspect-ratio:640 / 290;margin:1.5rem auto;background:var(--foreground);-webkit-mask:url(/ab-test/sketches/hypotheses.svg) center/contain no-repeat;mask:url(/ab-test/sketches/hypotheses.svg) center/contain no-repeat"></div>

Each test takes three steps:

**1. Measure the difference.** If $K_i$ of $n$ visitors sign up, the measured rate is $\hat p_i = K_i / n$, and the difference is $T_i = \hat p_i - \hat p_0$.

**2. Compare it with luck.** We test against the hardest case of $H_0$ to rule out, where both pages have the same rate, so we expect a difference of 0. The standard error (SE) says how far from 0 luck alone typically pushes it:

$$
z_i = \frac{T_i - \mathbb{E}[T_i \mid H_0]}{\text{SE}(T_i \mid H_0)} = \frac{\hat p_i - \hat p_0}{\sqrt{\frac{\hat p (1 - \hat p)}{n} + \frac{\hat p (1 - \hat p)}{n}}}
$$

Here $\hat p$ is the sign-up rate of both pages together. This version assumes that every person is counted once, that people don't influence each other, and that every page gets the same number of visitors.

**3. Turn it into a p-value.** The p-value is the probability of seeing a difference at least as large as the one we observed, if $H_0$ is true. In the formula, $z_i$ is what we observed, $Z$ is what luck alone could give, and $\Phi$ is the cumulative distribution function of the standard normal:

$$
\text{p-value}_i = P(Z \ge z_i \mid H_0) = 1 - \Phi(z_i)
$$

A p-value of 0.02 means that if the new page were only as good as the current one, only 2 in 100 tests would show a difference this large. So a small p-value makes luck a poor explanation. It is not the probability that $H_0$ is true.

**Testing many pages at once.** With a single test, we call the new page a winner if its p-value is at most $\alpha = 5\%$. But every extra test is another chance for luck to produce a false winner: with three tests, the risk grows to as much as 15%. The Bonferroni correction divides $\alpha$ by the number of tests, so the total risk stays at 5% or less:

$$
\text{page } i \text{ wins if } \text{p-value}_i \le \frac{\alpha}{M}
$$

With three new designs, each one has to reach 1.7%. If several pages win, we deploy the one with the highest measured rate. If none does, the current page stays. That doesn't mean the pages are equal, only that we couldn't show that a new one is better.

**Three rules before you trust the result:**

- **Decide the number of visitors in advance.** At a 10% sign-up rate and three new designs, an 80% chance of detecting a 2-point improvement takes about 4,300 visitors per page. For 1 point it takes about 16,600.
- **Don't stop early because a result looks good.** Every extra look is another chance for luck to produce a false winner.
- **Expect the real improvement to be smaller.** We pick the highest measured rate, and part of what made it the highest is probably luck. This is called the winner's curse.

## The bandits

For each visitor $t$, a bandit picks an action $A_t$, the page to show. $Q_t(a)$ is the sign-up rate measured so far for page $a$, and $N_t(a)$ is how many visitors have seen it. I tried three kinds:

**ε-greedy** shows the best page so far, but with a small probability $\varepsilon$ it shows a random one, in case another page is better.

$$
A_t = \begin{cases} \arg\max_a Q_t(a) & \text{prob. } 1 - \varepsilon \\ \text{a random page} & \text{prob. } \varepsilon \end{cases}
$$

**UCB** (upper confidence bound) adds the uncertainty of each action to its measured rate. The fewer visitors a page has had, the less sure we are about it, and the larger the square root. So UCB picks a page either because it does well or because we know too little about it. $c$ sets how much uncertainty counts. A page nobody has seen yet always goes first, so every page is shown once at the start.

$$
A_t = \arg\max_a \Bigg[ \underbrace{Q_t(a)}_{\text{measured rate}} + \underbrace{c \sqrt{\frac{\ln t}{N_t(a)}}}_{\text{uncertainty}} \Bigg]
$$

**Gradient** does not compare rates. It keeps a preference $H_t(a)$ for each page and picks pages at random, favouring those with a higher preference. A sign-up raises the preference of the page shown, and no sign-up lowers it slightly.

$$
P(A_t = a) = \frac{e^{H_t(a)}}{\sum_b e^{H_t(b)}}
$$

All three follow the same loop and differ only in how they pick a page and what they update:

<div class="border" style="padding:0 1.25rem;margin:1.5rem 0">

**A general bandit algorithm**

Start with $Q(a) = 0$, $N(a) = 0$ and $H(a) = 0$ for every page $a$. Then, for each visitor $t = 1, 2, \dots$

1. Pick a page: $A \leftarrow \text{select}(Q, N, H, t)$, where $\text{select}$ is ε-greedy, UCB or gradient
2. Show it: $R \leftarrow 1$ if the visitor signs up, otherwise $0$
3. Count the visitor: $N(A) \leftarrow N(A) + 1$
4. Learn from the result:
   - ε-greedy and UCB: $Q(A) \leftarrow Q(A) + \frac{1}{N(A)} \big[ R - Q(A) \big]$
   - Gradient: $H(a) \leftarrow H(a) + \alpha \big( R - \bar R \big) \big( \mathbb{1}[a = A] - P(a) \big)$ for every page $a$

</div>

If several pages are equally good in step 1, one of them is picked at random. For ε-greedy and UCB, step 4 keeps a running average of each page's results. For gradient, $\bar R$ is the average result over all visitors so far, $P(a)$ is the probability of picking page $a$, and $\alpha$ is the step size. Adapted from Sutton and Barto [2], Chapter 2.

## Which one loses fewer sign-ups?

In real life you never learn the true sign-up rates, so you can't check which method chose well. In a simulation you can, because you set the rates yourself. It works like this:

1. **Create the pages.** Each of the $M + 1$ pages gets a hidden sign-up rate $p_i \sim \text{Beta}(a, b)$, because a Beta always gives a number between 0 and 1, and $a$ and $b$ set the average rate $\mu$ and the spread $\sigma$ between pages. The rate stays the same for the whole run.
2. **Send visitors.** Each visitor is a coin flip that lands on "sign up" with probability $p_i$, the rate of the page they see: $X \sim \text{Bernoulli}(p_i)$.
3. **Learn, then deploy.** Every method learns from $(M + 1) \cdot n$ visitors, then shows its chosen page to as many again.
4. **Score.** We count the share of expected sign-ups lost compared with showing everyone the best page from the start.
5. **Repeat.** One run could be luck, so we do this $R$ times with new pages each time, the same ones for every method.

The experiment runs in your browser, so change the settings and rerun it.

<div id="bandit-sim" class="not-prose" style="margin:1.5rem 0;color:var(--foreground)">
<form style="font-size:.85rem">
<div style="display:flex;flex-wrap:wrap;gap:.5rem 1rem;align-items:end">
<label>Variants M<br><input data-k="M" type="number" value="3" min="1" max="20" step="1" style="width:5rem" class="border px-1"></label>
<label>Visitors per page n<br><input data-k="n" type="number" value="12500" min="10" max="50000" step="any" style="width:7rem" class="border px-1"></label>
<label>Repeats R<br><input data-k="runs" type="number" value="100" min="2" max="300" step="1" style="width:5rem" class="border px-1"></label>
<button type="submit" class="border border-accent px-3 py-1 text-accent">Rerun</button>
<button type="button" data-k="new" class="border border-accent px-3 py-1 text-accent">New seed</button>
</div>
<details style="margin-top:.5rem"><summary style="cursor:pointer">More settings</summary>
<div style="display:flex;flex-wrap:wrap;gap:.5rem 1rem;align-items:end;margin-top:.5rem">
<label>Average rate μ (%)<br><input data-k="base" type="number" value="10" min="0.1" max="50" step="any" style="width:5rem" class="border px-1"></label>
<label>Spread σ (± points)<br><input data-k="sd" type="number" value="2.1" min="0" max="20" step="any" style="width:7rem" class="border px-1"></label>
<label>Significance α<br><input data-k="alpha" type="number" value="0.05" min="0.001" max="0.5" step="any" style="width:5rem" class="border px-1"></label>
<label>ε-greedy ε<br><input data-k="eps" type="number" value="0.05" min="0" max="1" step="any" style="width:5rem" class="border px-1"></label>
<label>UCB c<br><input data-k="c" type="number" value="0.3" min="0" max="5" step="any" style="width:5rem" class="border px-1"></label>
<label>Gradient α<br><input data-k="step" type="number" value="0.2" min="0" max="5" step="any" style="width:5rem" class="border px-1"></label>
<label>Seed<br><input data-k="seed" type="number" value="5" min="0" max="999999" step="1" style="width:6rem" class="border px-1"></label>
</div>
</details>
</form>
<p data-k="status" style="font-size:.85rem;opacity:.7;margin-top:1rem"></p>
<div data-k="out" style="margin-top:.5rem"></div>
</div>
<script src="/ab-test/ab-sim.js" defer></script>
<script src="/ab-test/bandit-sim.js" defer></script>

## Which one should you use?

Ask which mistake costs you more.

**If choosing slowly is expensive, use a bandit.** Think of a sale that ends on Sunday: by the time a test has a winner, the sale is over.

**If choosing wrong is expensive, use an A/B/n test.** Think of a new checkout that will stay for years: a few lost sign-ups now matter less than being sure.

| Your situation                             | Use        | Why                                      |
| ------------------------------------------ | ---------- | ---------------------------------------- |
| The campaign is short                      | Bandit     | It earns while it learns                 |
| You have many versions, and some are weak  | Bandit     | Weak pages quickly lose their visitors   |
| You need to know how much better a page is | A/B/n test | It measures every page equally well      |
| Weekdays and weekends behave differently   | A/B/n test | Every page gets the same mix of visitors |
| Sign-ups arrive weeks later                | A/B/n test | The split doesn't wait for results       |
| You want something simple to run           | A/B/n test | No live updates and no tuning            |

**How far to trust my numbers.** The simulation is kind to bandits: the true rates never change, and I tuned the bandits (on separate simulated pages) but not the test. A shorter test would lose less here, but pick the wrong page more often. In this setup, a short delay barely hurt the bandits: with sign-ups arriving 5,000 visitors late, a tenth of the learning phase, each still lost less than 2%, against about 9% for the test. With 25,000, half of it, they lost about 5%. Real delays can be longer and less regular.

## References

1. Brian Christian and Tom Griffiths, [_Algorithms to Live By_](https://algorithmstoliveby.com), 2016. Chapter 2, "Explore/Exploit".
2. Richard S. Sutton and Andrew G. Barto, [_Reinforcement Learning: An Introduction_](http://incompleteideas.net/book/the-book-2nd.html), 2nd edition, 2018. Chapter 2, "Multi-armed Bandits". Free online.
