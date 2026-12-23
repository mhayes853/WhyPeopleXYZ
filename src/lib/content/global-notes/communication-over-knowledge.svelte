<script module lang="ts">
  import type { GlobalNoteMetadata } from "#lib/content/global-notes.ts";

  export const metadata: GlobalNoteMetadata = {
    title: "Communication > Knowledge",
    date: "12/22/26",
  };
</script>

<p>
  Put simply, this title really means that the ability to acquire knowledge is
  more important than having knowledge itself. I think most of you would
  probably agree with that statement intrinsically, so this note is more about
  designing around this principle.
</p>
<p>
  Let’s start with a question. In an organization with many people producing
  something, is it more valuable to focus on communicating 100% accurate
  information, or is it more valuable to correct when things go wrong?
  Incorrectness is guaranteed even at a small team scale, so naturally a large
  organization is exponentially more prone to the problem.
</p>
<p>
  Imagine the information you communicate to a colleague has a 15% error rate
  (often it’s higher!). If that colleague has a similar error rate, errors will
  compound with each further communication until it reaches a point where at
  least one or more people have the complete wrong idea. In other words, this is
  inevitable in the same sense that network packets don’t always reach their
  destination in the same form.
</p>
<p>
  How did we solve this for networking? Error correcting codes are certainly
  helpful, but TCP also has to retry when it doesn’t receive an acknowledgement
  from its receiver. Such retries add overhead to the process of transmission,
  but nonetheless there’s a guarantee that it will reach the receiver eventually.
</p>
<p>
  Imagine a startup trying to pivot to a new product direction, and it becomes
  clear that what it has in mind and how it communicates/produces its ideas will
  almost certainly be wrong. Lots of error correcting and retries will be needed
  for it to reach its desired destination. Ideally, that process of error
  correction is not a long and strenuous one, as the startup would die otherwise.
</p>
<p>
  Bridging this to OOP, and my confusing note on
  <a href="/global-notes/forces-and-things">forces and things</a>, the bigger
  idea is not the “thing” but rather the “force”. For OOP, the “force” is
  messaging (not objects!). In the context of this note, “communication” is the
  force. Ideally, even knowledge itself (i.e. the thing) is also treated as a
  “force”.
</p>
<p>
  I think if one is trying to design a system around information and divining
  correlations and automations between a bunch of tools, it’s worth really
  thinking about the overall process of communication more so than just the
  mapping of information to automations between tools. Showing a user a set of
  correlations in some kind of “thread” is only a snapshot of today’s
  understanding. Therefore, keeping one “in the loop” so to speak, is more
  powerful than the information they receive at any given point in time.
</p>
