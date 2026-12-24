<script module lang="ts">
  import type { GlobalNoteMetadata } from "#lib/content/global-notes.ts";

  export const metadata: GlobalNoteMetadata = {
    title: "The Current Position of Libraries",
    date: "12/24/26",
  };
</script>

<p>
  At the beginning of the year, there was certainly a lot of talk about libraries
  being dead, and I’ve even written a few notes about that topic. To some extent,
  I think this has played out in the way I expected generally. That is, simple
  utility libraries that only saved syntax certainly lost their need to exist,
  but I find that agents still turn to using dependencies quite often. As such, I
  think libraries and frameworks will still have a major role going forward.
</p>
<p>
  Though, I would also extend the points made about libraries and frameworks to
  programming languages themselves. Today, syntax from a particular language is
  not the major concern for using it, but rather its technical aspects (memory
  model, type-safety, compiled vs interpreted, etc.) and its ability to guide
  agents towards producing quality code. This is where syntax still matters, but
  for guidance to agents more than humans.
</p>
<p>
  I think of libraries and frameworks in the same way. Either they have to solve a
  complex technical problem, or they have to guide agents towards making fewer
  mistakes. Ideally, both of those things are handled in a good framework, but
  some “API binding” libraries generally may focus on guidance more than solving a
  complex technical problem.
</p>
<p>
  Guidance is generally the more invisible aspect when building with agents, but
  it’s important because good guidance can prevent bugs before they happen (i.e.
  it acts like a self-verification mechanism). Another aspect about guidance is
  that the choice of programming language matters a lot for it since the language
  itself represents the literal decoded tokens from the model. Generally, most
  good libraries will have a sophisticated guidance (API design) layer, so it’s
  useful to be able to reason about syntax at the interface level if you’re
  developing such a library.
</p>
<p>
  From an engineering standpoint, I don’t need to have as much familiarity with
  the API and syntax for frameworks like UIKit, SwiftUI, TCA, GPUI, Next,
  TanStack, PyTorch, and others as I have in the past. However, I do need to know
  what those frameworks are capable of, and how to get the most out of them using
  agents.
</p>
<p>
  For smaller, more guidance-specific libraries, such as Valibot vs Zod, you may
  not even need to know that an agent picked them for a particular project.
  However, it’s still useful to know generally that a schema validator, in the
  case of Valibot/Zod, is useful for building apps in TypeScript. This is more or
  less reasoning at the systems component level rather than the syntax level.
</p>
<p>
  With these ideas in mind, it makes sense why Laravel Rust and Laravel Go exist.
  Laravel itself handles a complex technical problem (server-side tooling), and
  wraps that in a strong guidance layer. The guidance layer isn’t technically
  complex, so it’s not hard to maintain multiple versions of it in different
  languages. (For the technically difficult/non-guidance code from Laravel, I
  would try to share much of the core code in a Rust crate, and bind to it from Go
  and PHP. This is easier, and potentially more performant than maintaining 3
  separate implementations where drift is likely.)
</p>
<p>
  Some of my past notes have questioned whether or not frameworks like React and
  SwiftUI are necessary when agents can write Vanilla JS and UIKit. Certainly they
  can, but experience has shown that it will take many more tokens and PRs to fix
  all the subtle bugs that will arise from doing so. In that sense, right now
  (this could change) React itself acts as a verification mechanism that prevents
  many such subtle bugs from happening in the first place.
</p>
<p>
  Verification is of course another big topic right now given that it’s so easy to
  produce a ton of code. If you decide to implement the functionality from a
  library yourself, you inherently are also responsible for its verification
  mechanisms. Ideally, a good dependency handles the verification problem for you,
  which therefore increases trust.
</p>
<p>
  That being said, the culture around the NPM ecosystem pre-agents has had its
  consequences before, and certainly we should have learned our lesson there. For
  instance, I’m bearish on the idea of adopting a dependency for the core part of a
  system. This is because dependencies come with philosophies, and a misaligned
  philosophy in your core tends to create hacky workarounds in exactly the place
  where they shouldn’t be.
</p>
<p>
  For example, if STT (speech to text) is a core part of your system, I would try
  to have as few dependencies in the audio and inference pipeline as possible.
  This would mean using low-level abstractions for handling audio data, all the way
  to potentially writing custom kernels for your STT model based on your hardware
  and load instead of using a 3rd party inference platform. (That being said, in
  the MVP stages, it may be ok to take on more dependencies while the
  product/system is still being figured out.)
</p>
<p>
  With all that in mind, I see room for 2 kinds of libraries and frameworks today:
</p>
<ul>
  <li>
    <strong>Guidance Specific</strong> - Guiding the agents towards correct
    patterns at the level of code itself.
    <ul>
      <li>
        More likely to be language specific, and generally not technically complex.
      </li>
    </ul>
  </li>
  <li>
    <strong>Complexity Specific</strong> - Actually solving a complex technical
    problem, and packaging it as an SDK in many different languages.
    <ul>
      <li>
        Less likely to be language specific, but also requires a guidance layer.
      </li>
    </ul>
  </li>
</ul>
