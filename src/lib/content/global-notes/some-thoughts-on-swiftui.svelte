<script module lang="ts">
  import CodeBlock from "#lib/components/CodeBlock.svelte";
  import type { GlobalNoteMetadata } from "#lib/content/global-notes.ts";

  export const metadata: GlobalNoteMetadata = {
    title: "Some Thoughts on SwiftUI",
    date: "12/26/26",
  };
</script>

<p>
  It’s probably quite weird to be writing something like this nearly 7.5 years
  after the framework was released, but I think with agents there are some ideas
  that deserve attention. Personally, I started learning Swift about 5 years ago,
  and thus wrote my first line of SwiftUI on the same day. This means I’ve been
  using this framework for 5 years at this point, so it’s probably time for some
  thoughts.
</p>
<p>
  In terms of just syntax itself, I’ve always preferred SwiftUI over React. Having
  dedicated <code>onChange</code>, <code>onAppear</code>, and
  <code>onDisappear</code> modifiers just made more intuitive sense than having
  the conglomeration known as <code>useEffect</code> from React. I also just simply
  appreciated being able to set values directly instead of going through some kind
  of <code>setState</code> function. <code>@Environment</code> effectively acting
  as a single giant <code>useContext</code> also just makes sense, and it prevents
  the provider hell that we see in React apps today.
</p>
<p>
  That being said, the bigger issues I have with SwiftUI are its backends, or
  rather how little of the UIKit/AppKit surface is exposed by Apple. That, and the
  fact that it’s hard to take advantage of many lower-level UI concerns in SwiftUI
  (this is especially problematic for list performance). Many large SwiftUI apps
  use a non-trivial amount of UIKit or AppKit under the hood as a result. I also
  think this is why many people are simply rewriting their apps fully in UIKit and
  AppKit with agents. You just get more low-level control, and it’s no longer
  time-consuming to do such a rewrite.
</p>
<p>
  That being said, UIKit and AppKit aren’t perfect either, as both lack guardrails
  to guide agents towards avoiding subtle bugs due to being imperative. That is to
  say, there’s a higher chance that an agent will generate a view that looks
  correct at first glance, but that misses rare edge cases that cause subtle
  visual bugs (this is pretty much guaranteed in any complex app). A good
  declarative framework helps to prevent such subtle bugs, which is where SwiftUI
  should really be more useful ideally.
</p>
<p>
  Another big issue with SwiftUI is a lack of first-party view testing support,
  which is essential for agents to verify their outputs. To fix this, you only
  really have a few options:
</p>
<ul>
  <li>
    Use ViewInspector, but this often requires a lot of test-only hooks/hacks into
    various views.
  </li>
  <li>
    Use XCUITest, which is slow, cumbersome, and requires a simulator.
  </li>
  <li>
    Extract view logic into View Models or other kinds of
    <code>@Observable</code> objects just for the sake of testing.
  </li>
  <li>
    Write your own testing framework, which may be more viable today, but puts you
    in charge of its reliability.
  </li>
</ul>
<p>
  Lastly, I sort of wonder if SwiftUI’s syntax makes sense for agents. SwiftUI
  originally was written for humans, which is why we have things like
  <code>@Environment</code>, <code>@State</code>, and so on. However, I think
  agents would benefit from a more verbose but type-safe syntax since writing code
  itself is cheaper, and there would be no reason to trade type safety for
  convenience in such a scenario.
</p>
<p>
  I’m thinking along the lines of having explicit environment types like TCA did
  back in the day before the <code>Reducer</code> protocol, and potentially even
  TCA-style actions and effects. The single entry point nature of TCA is still
  incredibly powerful, and would allow agents to introduce instrumentation points
  quite well.
</p>
<p>
  For example, this kind of view would be incredibly annoying for humans to write
  constantly, but really isn’t much of a problem for agents.
</p>
<CodeBlock language="swift" code={`
struct MyView: View {
  struct Environment {
    let myService: any MyService
    let accessibilityEnableReducedMotion: Bool
    // Other properties...
  }

  struct State {
    var count = 0
    // Other properties...
  }

  func body(store: Store<State>, environment: Environment) -> some View {
    // Build view tree, Store allows one to mutate the state...
  }
}
`} />
<p>
  In this case, we remove property wrappers and therefore a lot of runtime magic
  that would be needed to power them from the framework side. Almost certainly,
  removing such runtime magic will lead to better performance. This is also better
  for Embedded Swift, which isn’t very friendly to runtime magic.
</p>
<p>
  In essence, I’ve always really liked SwiftUI from both a syntactical standpoint
  and a writing-code-by-hand standpoint. So it’s quite a shame to see it have many
  other flaws on the integration/feature parity side. Unfortunately, even its
  syntactical advantages aren’t as important anymore, as it was a framework
  designed in a time when only humans were writing the code. Granted, I think
  UIKit/AppKit are worse off syntactically with regards to agent usage, simply due
  to their imperative nature as well as also being designed for humans back in the
  day.
</p>
<p>
  Perhaps it’s time for a new agent-specific UI framework in Swift? Maybe we use a
  different language/framework altogether like Rust and GPUI (or potentially even
  write our
  <a href="https://tinlizzie.org/VPRIPapers/tr2013002_KSonward.pdf">own</a>
  language)? I think there’s a lot of room to improve things here.
</p>
<p>— {metadata.date}</p>
