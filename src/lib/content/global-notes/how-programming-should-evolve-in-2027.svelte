<script module lang="ts">
  import type { GlobalNoteMetadata } from "#lib/content/global-notes.ts";

  export const metadata: GlobalNoteMetadata = {
    title: "How Programming Should Evolve in 2027",
    date: "1/1/27",
  };
</script>

<p>
  Remember 2026? That year was probably the most fun year of my programming
  journey since I started nearly a decade ago.
</p>
<p>
  Ok, I had a lot of fun times building random side projects in college while
  failing classes on the side. Sorry CMPM 26 and CMPM 80K, but building apps was
  more fun than getting a passing grade 😢. Thankfully, all of this “building” gave
  me the ability to pass my actual CS classes with little effort…
</p>
<p>
  Regardless of my poor study habits, it’s probably clear by this point that
  programming at the end of 2025 was vastly different than programming at the end
  of 2026. 2027 will need to evolve programming further since we’ve seen how
  unhinged agents can get in 2026. For those who are rebelling against the agents
  as a result of this, I don’t think this is the right frame of mind going
  forward. At this point, I would say handwriting code is largely going the way of
  punchcards whether we like it or not.
</p>
<p>
  More particularly, it’s clear that more software is being produced than ever
  before with agents, including by non-technical people. As a result of this,
  we’ve seen many outages, security breaches, bugs, etc. It’s also clear there’s
  certainly a massive difference between the average builder and great ones. You
  can often tell by product/system quality, as great teams are handling the
  unhinged parts of agents much better than average teams (where agents are
  amplifying average to below average output).
</p>
<p>
  I think, for myself, that 2027 should be a year where we focus on making
  programming with agents inherently more reliable and visible while still
  maintaining the same shipping pace as today. In fact, focusing on such
  reliability and visibility will probably make shipping speed faster on its own
  regardless, as each release will subsequently require less patching/preliminary
  refactoring. To this end, there are many things to rethink about how we
  understand and view systems.
</p>
<p>
  A good analogy is explaining the human body to someone. One approach to this is
  to take groups of 50 cells at a time, and explain them one group at a time. Of
  course, this sounds ridiculous when the human body has trillions of cells, but
  it was the way software was built from 2025 and before. A typical IDE or text
  editor only displays 50 or so lines on a single display, and 1 line of code
  probably equates to a single cell. With systems spanning millions of lines of
  code, no wonder it was often so hard to be productive in them.
</p>
<p>
  However, at the end of 2026, even whether or not one should read the code is
  being brought into question. Going by our human anatomy example, this would be
  like staring at the human body and pointing out that it has arms, legs, a torso,
  hands, etc. Sure, this is useful information, but it lacks any sort of
  granularity as to how these “features” of the human body work internally. Also
  no, just because someone’s arm moves properly, and the fact that we know that
  “human production” (sorry, this has to remain age appropriate) produces another
  proper human instance doesn’t mean we can trust that all humans function
  properly.
</p>
<p>
  This is to say that the answer to whether or not to read the code shouldn’t
  depend solely on the “models being good enough” to trust (“human production”) or
  solely on verification mechanisms (the arm moves properly).
</p>
<p>
  In essence, we’ve shifted views from extremely microscopic to extremely
  macroscopic in the span of a year, and I don’t think either approach is ideal.
  There are certainly better ways of expressing software systems both from a
  writing and reading standpoint with agents, and I don’t think we’ve found a good
  approach yet. To fix this, I think there needs to be more of a visual connection
  as to how a particular prompt or change to a system will affect its overall
  function. I don’t think just seeing the final output with an agent showing some
  markdown or fancy diagrams of how the change works in a thread is enough here.
</p>
<p>
  Also, if you use TUIs like Claude Code or Codex CLI, and not a GUI like T3 Code,
  you may not even get to see the fancy diagrams which are a massive help. I
  generally don’t use the terminal nearly as much these days as a result of this,
  which I think is largely a good thing in the longer term.
</p>
<p>
  Where does code get relegated to in this new world? If programming languages
  didn’t matter, I don’t think Blood would be getting the amount of hype that it
  currently is. The same goes for libraries and frameworks (see GPUI), as agents
  still use them heavily in spite of people saying they’re effectively dead (I
  wrote a recent <a
  href="https://whypeople.xyz/global-notes/the-current-position-of-libraries">note</a>
  on this topic).
</p>
<p>
  Today, I see code as an “aspect” of a system that is more equal to others that
  had tendencies to be deprioritized from 2025 and earlier (testing is a major one
  in particular). When I’m working on a library or framework, it’s my obligation
  to read and understand the public API, even if I can’t feasibly read every
  single line of its implementation. When I’m working on application code or an
  otherwise important piece of functionality, it’s still my obligation to ensure
  the code is properly organized and to recognize whether the overall approach
  makes sense even if I can’t feasibly read every line of it.
</p>
<p>
  At the present time of writing this, I find that agents produce a “working”
  solution when given a task, but that such a solution is often naive initially
  (i.e. the code itself is probably “correct” for the problem at hand, but lacks
  awareness of the bigger picture). Most often, such naivety comes in the form of
  unnecessary complexity, bloated code/tests, breaking conventions, or just not
  fully understanding the requirements. Still, we’re much better off than we were
  in January of 2026 on this front.
</p>
<p>
  Sure, I don’t really care that much if an agent writes 10 lines to implement the
  same functionality that could be implemented in 5 lines, or if it uses a
  <code>for</code> loop instead of <code>map</code>. However, I do care if it
  introduced 2 times as many overall components as necessary at the architectural
  level or is using <code>@unchecked Sendable</code> everywhere.
</p>
<p>
  Not handling this complexity creep just makes things either harder or less
  efficient later on. For example, allowing <code>@unchecked Sendable</code> by
  default on any “thread-safe” class in Swift Concurrency can result in many more
  (often 100s to 1000s) <code>@unchecked Sendable</code> classes created by future
  agent threads in a short period of time. In each case, the agents think what
  they’re doing is justified, but in actuality a bunch of rare concurrency-related
  issues arise in production. Therefore, it’s best to keep track of these things
  earlier on by reading the appropriate code.
</p>
<p>
  One thing stands above all else though, which is the question of how we keep the
  same shipping pace, or increase it while improving reliability and shipping
  fewer bugs. Software has always taken a “ship fast, fix later” stance except in
  safety critical domains where doing so risks causing damage of some kind (data
  loss, human deaths, etc). The reason software has been able to take this
  approach is because it is “soft” in the first place, but I don’t think such a
  property should be an inherently justifiable reason for the amount of bugs that
  exist today.
</p>
<p>
  More or less, we’ve already scaled the “ship fast” part many times over, but we
  need to scale the “fix later” part more. If every fix has to go through a
  development team (this includes agents that autonomously fix issues or resolve
  incidents without human intervention) just to be propagated to everyone, then
  it’s not a scalable “fix later” process. When I think of a scalable “fix later”
  process, I think of error-correcting codes or TCP. In both those cases, the
  process works autonomously, instantaneously, is decentralized, requires no
  intervention, and is reliable 99.9% of the time.
</p>
<p>
  This also rules out <code>npx t3 triage</code> or otherwise having a human
  prompt an agent to fix the software on their end, as most humans will be
  incapable of this in the general public.
</p>
<p>
  If the desirable uptime of a backend service is three 9s (99.9%), then I think a
  scalable “fix later” process should achieve the same reliability rate. If
  error-correcting codes or TCP didn’t have such a reliability rate, then the
  internet itself wouldn’t be viable for business. Likewise, apps that often
  achieve lower than such a reliability rate can be disruptive to use at times
  (e.g. GitHub).
</p>
<p>
  What a scalable “fix later” process looks like I think is a much larger research
  problem, but at least there’s a lot of prior art to take from here. Regardless,
  I would rather have a scalable “fix later” process than to focus solely on
  mechanisms that “prevent as many bugs as possible” such as formal verification.
</p>
<p>
  The issue is that while formal verification is a very useful idea, it is
  “preventative” rather than “corrective” since it requires formally modeling
  every scenario that could possibly happen. Often, we don’t know the vast
  majority of those scenarios when building systems, and discovering them is
  expensive even with agents. In a sense, it lacks science.
</p>
<p>
  In essence, 2027 needs to be a year where our existing infrastructure
  (languages, libraries, frameworks, etc.) is rethought with respect to agents,
  and scaled accordingly. It’s a really fun time to be building stuff right now,
  but it’s also a transitional period in which software engineering will need to
  take “engineering” more seriously. The bar has only gotten higher as a result,
  not lower, and software practices themselves need to evolve for the first time
  in decades as a result.
</p>
