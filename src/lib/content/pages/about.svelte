<script module lang="ts">
  import ReadingTime from "#lib/components/ReadingTime.svelte";
  import type { PageMetadata } from "#lib/content/pages.ts";

  export const metadata: PageMetadata = {
    title: "About",
    description: "",
    nav: ["home", "about", "globalNotes"],
    progressBar: false,
  };
</script>

<article>
  <h1 id="about" class="title">About</h1>

  <ReadingTime />

  <h2 id="promotional-bio">Promotional Bio</h2>
  <p>
    I’ve worked in startups and on open source projects, and do so to this day.
    My open source work has been adopted by many individuals as well as both
    small and large companies (Apple, Amazon). I’m currently focused on AI
    inference, performance sensitive code, and user interfaces based around
    those paradigmns.
  </p>
  <p>
    At present, I work fulltime at
    <a href="https://circleback.ai/">Circleback (YC W24)</a> shipping for
    enterprises and other notable companies.
  </p>
  <p>
    I also hold a Bachelors in Computer Science and Engineering from UCSC
    (2023).
  </p>

  <h2 id="real-bio">Real Bio</h2>
  <p>
    I aim to create a dynamic medium for enlightened thought that creates
    systems literacy in the masses.
  </p>
  <p>Some ideas, and the people inspiring them:</p>
  <ul>
    <li>
      Systems, Processes, Exploration, and Ways of Thinking (Alan Kay)
    </li>
    <li>
      Dynanicism, Thinking the Unthinkable, and Inventing on Principle (Bret
      Victor)
    </li>
    <li>
      Continuous Improvement, Collaboration, and Augmentation (Douglas
      Engelbart)
    </li>
    <li>Conceptual Models (Don Norman)</li>
    <li>
      Rich Learning Environments (John Holt, John Taylor Ghatto, Seymour
      Papert)
    </li>
    <li>Autonomy and Intrinsic Motivation (Richard M. Ryan, Edward L. Deci)</li>
    <li>
      Human Behavior as a Predictable Flakey System (Robert Sapolsky)
    </li>
    <li>The Art of Discovery and Systems Design (Richard Hamming)</li>
  </ul>
</article>
