<script module lang="ts">
  import CrystalScene from "#lib/components/CrystalScene.svelte";
  import ReadingTime from "#lib/components/ReadingTime.svelte";
  import type { PageMetadata } from "#lib/content/pages.ts";

  export const metadata: PageMetadata = {
    title: "About",
    description: "",
    nav: ["home", "about"],
    progressBar: false,
    // The crystal's scene is this page's night sky.
    planet: false,
    tracksReading: false,
  };
</script>

<article>
  <h1 id="about" class="title">About</h1>

  <ReadingTime />

  <CrystalScene
    class="mb-10 aspect-[16/10] w-full rounded-[1.5rem] border border-line max-[720px]:aspect-square"
  />

  <p>Some info about me.</p>

  <h2 id="promotional-bio">Promotional Bio</h2>
  <p>
    Matthew works in startups and open source projects that provide high
    agency. His work from both channels has been adopted by many individuals as
    well as both small and large companies (Apple, Amazon, and others). He’s
    currently focused on AI inference, performance sensitive code, shared
    memory, and user interfaces based around those paradigms.
  </p>
  <p>
    He currently works as a Software Engineer at
    <a href="https://circleback.ai/">Circleback (YC W24)</a>, and holds a
    Bachelors in Computer Science and Engineering from UCSC.
  </p>

  <h2 id="real-bio">Real Bio</h2>
  <p>
    I aim to create a dynamic medium for enlightenment that instills systems
    literacy in the masses.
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
  </ul>

  <h2 id="human-info">Human Info</h2>
  <ul>
    <li>Male</li>
    <li>5’ 10”</li>
    <li>165 lbs</li>
    <li>🍰 12/14/2001</li>
    <li>
      Current Residence: East Bay Area.
      <ul>
        <li>
          I’m also interested in moving to SF/SV Peninsula in the mid-term
          future.
        </li>
      </ul>
    </li>
  </ul>

  <h2 id="random-facts">Random Facts</h2>
  <p>I’m going to put these in 3rd person for absolutely no reason.</p>
  <ul>
    <li>
      Drinks a Celsius everyday at 3 PM as a dedicated ritual.
      <ul>
        <li>
          Has stated that he will instigate capital punishment for anyone who
          interrupts this ritual or otherwise steals his supply of Celsius.
        </li>
        <li>
          In one case, a co-worker took one of his Celsiuses as the team went
          to lunch, and was forced to drain it when still 2/3 full after
          getting to the restaurant due to their rules. When the team got
          back, the same co-worker had the audacity to take <em>another</em>
          one of his Celsiuses. Both crimes were unforgivable.
        </li>
        <li>
          In another case, a co-worker challenged him to not drink any Celsius
          during a 3 week time period. Fortunately, he found a loophole in the
          challenge, and was able to keep drinking them to the dismay of his
          co-worker.
        </li>
      </ul>
    </li>
    <li>
      Lost 40 lbs over 3 months in early-mid 2025 after weighing 205 lbs, and
      has kept it off since.
      <ul>
        <li>
          He’s pretty particular about maintaining a lean physique in modern
          times.
        </li>
      </ul>
    </li>
    <li>
      Wrestled in High School, and was coached by one of the world’s best
      wrestlers his senior year (Casey Strand).
      <ul>
        <li>
          He also got a concussion in his first ever match during his freshman
          year.
        </li>
      </ul>
    </li>
    <li>
      He wants to climb Mt. Shasta with his friends in the future, but they
      keep making excuses.
      <ul>
        <li>It’s only like 14,000 ft. Like how hard can it be?</li>
      </ul>
    </li>
    <li>He may or may not be related to a past US president.</li>
    <li>
      He plays on a slow-pitch softball team on Thursdays from March to early
      November each year.
      <ul>
        <li>
          The team sucked this past year, and not because of him (apparently).
        </li>
        <li>
          They’ve done much better in previous years however, so maybe next
          year will repeat that.
        </li>
      </ul>
    </li>
    <li>Performed at Carnegie Hall once.</li>
  </ul>
</article>
