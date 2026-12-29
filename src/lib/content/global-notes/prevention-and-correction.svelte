<script module lang="ts">
  import type { GlobalNoteMetadata } from "#lib/content/global-notes.ts";

  export const metadata: GlobalNoteMetadata = {
    title: "Prevention and Correction",
    date: "12/28/26",
  };
</script>

<p>
  Code production is probably up 10x to 100x since the beginning of 2026, and
  shows no signs of stopping soon. Engineers that are power users of agents cannot
  feasibly read every line of code produced by an agent if they want to maintain
  their current shipping pace. On the other hand, more ability to produce code
  also means more time to create things like more powerful integration/E2E test
  suites, performance optimizations, infrastructure, etc. that were previously too
  time-consuming to justify.
</p>
<p>
  I would say that the rate of bugs shipped has kept up with the pace of writing
  new agent code. Since code production is higher, we’re naturally dealing with
  more bugs at the same time. To counter, however, fixing them is mostly a single
  prompt away, which has prompted some to create automations around fixes. (This is
  perhaps where the notion of a “software factory” comes into play, but I really
  think that term is too weak of an idea, to be honest.)
</p>
<p>
  In response to this, we’ve seen a huge shift towards more investment in
  verification mechanisms. I’ve also written a few notes about how “understanding”
  still needs to be paired with such verification (understanding != reading code).
  Formal verification is seemingly being touted as a holy grail of sorts in this
  domain, hence libraries like tla-ts and languages like Lean becoming popular. I
  think of these ideas as preventative measures, since their goal is to prevent
  bugs from being shipped in the first place.
</p>
<p>
  On the other hand, software at large has a tendency to take a “ship fast, fix
  later” philosophy, which is only possible due to the fact that software is
  mutable in the first place. This is what we’ll call a “corrective” philosophy, as
  it addresses issues after the fact. There are certainly many in the
  “preventative” camp that are against this corrective philosophy (I’ve been
  there), and would probably lean more towards preventative measures before
  shipping anything. To the preventative group’s credit, software is more buggy
  than ever (this hasn’t really changed so far with agents), and some
  safety-critical domains have little tolerance for bugs.
</p>
<p>
  However, shipping fast means iterating fast on the <em>purpose</em> of a system
  (ie. Does this benefit people in the first place?), which is why smaller startups
  and greenfield projects opt for it. The downside is the number of bugs that exist
  in such systems today, but I largely think this is because we’re operating with
  very primitive tools as an industry. The goal should ideally be to ship reliable
  software fast, which I think inherently requires more evolution of the corrective
  camp.
</p>
<p>
  I’ve been thinking about this
  <a href="https://x.com/theo/status/2137001973396238527">thread</a>
  a lot here about T3 Code in particular, and I would certainly describe T3 Code as
  a system that would benefit a lot from more evolved corrective measures. I agree
  with Theo that the presence of bugs is unavoidable for T3 Code and other similar
  products, but I take more of an issue with the fact that the existing corrective
  processes we have today do not scale. That is, every bug requires some sort of
  prompt or thread by a T3 Code contributor to fix, and then for a PR to be merged.
  If we’re lucky, some of these bugs can be batched under a single prompt or
  thread, but it’s still manual and time-consuming nonetheless.
</p>
<p>
  This is far from an instantaneous process, even with the speed that T3 Code is
  shipping at. To put it into perspective, T3 Code is a small team of engineers
  (with many occasional external contributors, but many only drive-by) dealing with
  bugs from inevitably millions of total users (they just reached 1 million at the
  time of writing this). Other products at larger companies almost certainly have a
  worse team-to-user ratio here, and thus fixes take longer (alongside bureaucracy
  that T3 Code’s small team lacks, as well as potentially lesser talent).
</p>
<p>
  At this time, I don’t know exactly what a scalable corrective measure would look
  like, but there is thankfully a lot of prior art in computing for this. For the
  prior art, the core idea is to assume that things will go wrong, and design
  everything around that premise. The internet and TCP/IP itself are perhaps the
  greatest examples of corrective measures, but error-correcting codes (eg. Hamming
  codes) are also another great example.
</p>
<p>
  For the case of error-correcting codes, there’s an assumption that data will be
  physically damaged in transmission from sender to receiver, so parity bits are
  introduced to correct such damage. Obviously, error-correcting codes cannot
  recover data that is too far damaged, but they work reliably enough to run
  critical systems on.
</p>
<p>
  TCP assumes that network packets won’t be received in the order they were sent, if
  they are received at all. Thus, it bakes in the notion of a handshake,
  acknowledgements, sequence numbering, and retrying to guarantee fully reliable
  delivery. Without TCP, the internet would not be a reliable enough platform to
  build the web and subsequent systems on top of.
</p>
<p>
  So a scalable corrective measure for code would have to inherently assume that
  users will experience bugs on <em>their environment</em> in production. From
  there, it would need a well-defined and engineered process to fix such bugs
  without human intervention in a very short time window. It’s a TCP for code, so to
  speak, and I tend to think this is the most sensible way to reach a world where
  software can be shipped fast with few bugs.
</p>
<p>
  I should clarify that I’m not referring to a “software factory” here if we are to
  take the term as it’s used today (ie. Autonomous agents producing code/software
  upon events occurring like a planned schedule, explicit prompt, external bug
  report, feature request, etc.), far from it, in fact. The point is to fix the
  problem where it’s at, like error-correcting codes or TCP, whereas a conventional
  software factory will always go through an authority (ie. the repo for the
  codebase). This process should be fast, reliable, and possibly even proactive.
</p>
<p>
  In other words, I think this is an important problem space that will require a lot
  of rethinking of things down to the OS level. Unfortunately, some OSes wouldn’t
  particularly be thrilled with what changes would need to occur for this to be
  possible (there’s a certain fruit company I have in mind). That being said,
  there’s probably a much more powerful line of thinking for achieving this that I’m
  currently not aware of, but it will be hard nonetheless.
</p>
<p>— {metadata.date}</p>
