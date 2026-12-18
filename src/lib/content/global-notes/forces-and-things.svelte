<script module lang="ts">
  import type { GlobalNoteMetadata } from "#lib/content/global-notes.ts";

  export const metadata: GlobalNoteMetadata = {
    title: "Forces and Things",
    date: "12/17/26",
  };
</script>

<p>
  Often we like to talk about systems in terms of kinds of entities and what
  actions can be taken. For example, Objects and Messages, Data Structures and
  Algorithms, People and Action Items, etc. A “force” would equate to the
  action (messages, algorithms, action items) and a “thing” will equate to the
  entity (objects, data structures, people). In essence, we tend to think that
  things create the forces.
</p>
<p>
  This is generally a natural and incredibly normalized way to think about
  things, so we often do so without second thought. However, I think this
  thinking is a mistake in systems thinking, although the reasoning for this
  isn’t intuitive at first. This note isn’t about talking about forces and
  things necessarily, but rather an exploration in getting you to think in more
  powerful ways. Forces and things are simply 2 terms for illustrative
  purposes.
</p>
<p>
  Using OOP as an example, or more so what happened to it once it started
  gaining industry adoption in the 80s and 90s. The industry centered around
  “objects”, hence we get things like C++ and Java that ignore much of the
  “messaging” aspect of OOP. Alan Kay has stated that messaging was always the
  more powerful idea, and it really shows when you see what C++ and Java are
  like today. That is to say, objects are strictly and statically defined
  constructs of both languages that cannot be changed. That is to say, you
  cannot change the notion of what a “class” is itself in Java or C++, even
  though it may be useful to do so.
</p>
<p>
  Instead of thinking about “the force” (messaging), they focused on “the
  thing” (objects) and thus ended up with a much weaker “force” as a result.
  This certainly sounds confusing, so I’ll state this plainly.
  <em
    >Thinking about “things” is a much weaker idea than considering “things” as
    “forces”.</em
  >
  (From a retrospective, this was the mistake of OOP, including Smalltalk. Once
  a separation of objects and messages became clear at the conceptual level,
  the industry focused on the weaker idea of the two.)
</p>
<p>
  In essence, I believe thinking about just “forces” is a far more powerful idea
  than thinking about “things” and “forces” separately. But how does this make
  any sense? How do you only have actions without an entity (thing) carrying
  them out? Secondly, how is this a more powerful idea than thinking about
  forces and things separately?
</p>
<p>
  Let’s illustrate with People and Action Items (tasks, tickets, issues,
  projects, etc. also substitute here), which represents a large category of
  software. Naively, we think that people carry out action items, which is why
  we tend to think of the impact of people in an organization by their existing
  capabilities (especially when hiring).
</p>
<p>
  However, let’s say an engineer is given an action item to fix a routine bug
  from a brief meeting. What actually happens is they open their laptop, write
  a prompt to an agent (potentially with a screenshot or error message of the
  bug), wait for their agent to respond, and iterate until the bug is fixed on
  their end. Then, the fix has to be reviewed by others (including agents),
  approved, and then deployed to production.
</p>
<p>
  What we thought of here wasn’t merely a person completing an action item, but
  rather a force otherwise known as a <em>process</em> doing so.
</p>
<p>
  In fact, the notion of “process” really goes deeper than just this example.
  Consider that a living human being is simply the current state of many
  biological processes acting in tandem with each other. When viewed this way, a
  person <em>is</em> a process, and therefore <em>is</em> a force themselves.
  The same can be said about other kinds of entities (agents, objects, data
  structures, etc.) if you do a similar thought exercise yourself with those.
</p>
<p>
  Going back to our people and action items example, if we take the view that
  forces invoke forces (i.e. processes complete action items), we can think of
  the design of an organization at a much more powerful level. Why more
  powerful? A person is a process that is part of a larger process to execute
  the organization’s function. Therefore, we can think about optimization on far
  more surfaces than just pairing the right humans to the right tasks.
</p>
<p>
  The simplest way to explain this is that less bureaucracy allows better people
  to do more because bureaucracy is a process that intentionally adds friction
  within a larger process. When bureaucracy is optimized away, so is the
  friction. Therefore, a person with the same capabilities will do better in a
  non-bureaucratic environment than a bureaucratic one. Nothing about the person
  changed, yet the overall force is stronger in a non-bureaucratic environment.
</p>
<p>
  Really, if there’s one takeaway from this confusing piece of drivel, it’s to
  think about what a <em>process</em> really is. Understanding that will get you
  most of the way there.
</p>
